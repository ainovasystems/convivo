-- =============================================================================
-- RDL 29/2026, bloque 2 de 2: normas de publicación de anuncios.
--
--  1. Duración mínima de 32 días (más de 31) en todos los anuncios con fecha de
--     fin, y estancia mínima de 2 meses o más (1 mes puede ser de 28 a 31 días).
--     El precio ya era siempre mensual: no hay precio por noche ni por semana.
--  2. Anuncio temporal (curso o fechas concretas) de habitación o piso: causa
--     obligatoria (los mismos tipos que en el contrato) y como mucho 12 meses.
--     Solo se guarda el tipo de causa: nunca el detalle ni documentos.
--  3. Particular o profesional: lo declara quien publica (no se verifica).
--  4. Realquiler: si quien publica es un inquilino, la casilla del
--     consentimiento escrito del propietario es obligatoria; se guarda cuándo
--     se marcó (lo fija la BD, la primera vez, y no cambia).
--  5. Los anuncios publicados que no cumplen la duración quedan en pausa hasta
--     que su dueño los edite (no hay ninguno con precio por noche: la columna
--     no existe).
--
-- Los anuncios publicados antes de esta migración sin la declaración o sin la
-- causa del temporal siguen publicados (el encargo solo pausa los de menos de
-- 32 días): esas reglas se exigen al publicar, al reactivar y al editar desde
-- la app, que pide los datos que faltan.
--
-- Espejo en la app: src/lib/listings/rdl.ts (si cambias una, cambia la otra).
-- BORRADOR pendiente de revisión del abogado.
-- =============================================================================

alter table public.listings
  add column publisher_type text
    constraint listings_publisher_type_valid check (publisher_type in ('individual', 'professional')),
  add column publisher_role text
    constraint listings_publisher_role_valid check (publisher_role in ('owner', 'tenant')),
  add column sublet_consent_at timestamptz,
  add column seasonal_cause text
    constraint listings_seasonal_cause_valid check (seasonal_cause in ('studies', 'work', 'medical', 'works', 'other'));

comment on column public.listings.publisher_type is 'Quien publica declara si lo hace como particular (individual) o como profesional (professional). No se verifica.';
comment on column public.listings.publisher_role is 'owner: propietario o quien la gestiona en su nombre; tenant: inquilino que realquila.';
comment on column public.listings.sublet_consent_at is 'Cuándo marcó quien realquila la casilla «Tengo el consentimiento escrito del propietario». La fija la BD.';
comment on column public.listings.seasonal_cause is 'Tipo de causa de un anuncio temporal (como en el contrato). Nunca el detalle.';

alter table public.listings
  -- Un «busco» no ofrece vivienda: nada de esto aplica.
  add constraint listings_rdl_fields_not_seeking check (
    kind <> 'seeking'
    or (publisher_type is null and publisher_role is null and sublet_consent_at is null and seasonal_cause is null)
  ),
  add constraint listings_cause_only_temporal check (rental_term <> 'indefinite' or seasonal_cause is null),
  add constraint listings_consent_only_tenant check (publisher_role = 'tenant' or sublet_consent_at is null);

-- -----------------------------------------------------------------------------
-- Pausa de los anuncios publicados que no cumplen la duración mínima.
-- -----------------------------------------------------------------------------
update public.listings
   set status = 'paused'
 where status = 'active'
   and (
     (rental_term <> 'indefinite' and available_until is not null
       and available_until - coalesce(available_from, move_in_date) < 32)
     or min_stay_months < 2
   );

-- Desde ahora, ningún anuncio publicado puede durar menos de 32 días ni pedir
-- una estancia mínima de 1 mes. Un pausado o un borrador sí (se corrige al editar).
alter table public.listings
  add constraint listings_min_duration check (
    status <> 'active'
    or rental_term = 'indefinite'
    or available_until is null
    -- un fin anterior a la entrada ya lo rechaza listings_until_after_start
    or available_until <= coalesce(available_from, move_in_date)
    or available_until - coalesce(available_from, move_in_date) >= 32
  ),
  add constraint listings_min_stay_months check (status <> 'active' or min_stay_months is null or min_stay_months >= 2);

-- -----------------------------------------------------------------------------
-- Fecha de la casilla de realquiler: la pone la BD (el cliente no la puede
-- adelantar ni atrasar) la primera vez que se marca, y se conserva mientras
-- siga marcada. Si deja de ser un realquiler, se borra.
-- -----------------------------------------------------------------------------
create function private.listings_sublet_consent()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.publisher_role is distinct from 'tenant' then
    new.sublet_consent_at := null;
  elsif new.sublet_consent_at is not null then
    if tg_op = 'UPDATE' and old.publisher_role = 'tenant' and old.sublet_consent_at is not null then
      new.sublet_consent_at := old.sublet_consent_at;
    else
      new.sublet_consent_at := now();
    end if;
  end if;
  return new;
end;
$$;

create trigger listings_sublet_consent
  before insert or update on public.listings
  for each row execute function private.listings_sublet_consent();

-- -----------------------------------------------------------------------------
-- Qué impide publicar una habitación o un piso según estas normas (null si nada).
-- -----------------------------------------------------------------------------
create function private.listing_rdl_problem(
  p_kind public.listing_kind,
  p_rental_term public.rental_term,
  p_available_from date,
  p_available_until date,
  p_publisher_type text,
  p_publisher_role text,
  p_sublet_consent_at timestamptz,
  p_seasonal_cause text
)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_kind = 'seeking' then null
    when p_publisher_type is null then 'Indica si publicas como particular o como profesional'
    when p_publisher_role is null then 'Indica si eres el propietario o si realquilas'
    when p_publisher_role = 'tenant' and p_sublet_consent_at is null
      then 'Para realquilar hace falta el consentimiento escrito del propietario'
    when p_rental_term <> 'indefinite' and p_seasonal_cause is null
      then 'Un alquiler temporal necesita su causa (estudios, trabajo, tratamiento médico, obras u otra)'
    when p_rental_term <> 'indefinite' and p_available_until > (p_available_from + interval '12 months')::date
      then 'Un alquiler temporal dura como mucho 12 meses'
  end;
$$;
grant execute on function private.listing_rdl_problem(
  public.listing_kind, public.rental_term, date, date, text, text, timestamptz, text
) to authenticated, service_role;

-- Se comprueba DESPUÉS de los CHECK (primero lo básico: título, precio…).
-- Un anuncio que ya estaba publicado sin cumplir (anterior a esta migración)
-- puede seguir cambiándose mientras siga publicado (p. ej., sus fotos), pero
-- no se publica, ni se reactiva, ni deja de cumplir si ya cumplía.
create function private.listings_rdl_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_problem text;
begin
  if new.status <> 'active' then
    return null;
  end if;
  v_problem := private.listing_rdl_problem(
    new.kind, new.rental_term, new.available_from, new.available_until,
    new.publisher_type, new.publisher_role, new.sublet_consent_at, new.seasonal_cause
  );
  if v_problem is null then
    return null;
  end if;
  if tg_op = 'UPDATE' and old.status = 'active' and private.listing_rdl_problem(
    old.kind, old.rental_term, old.available_from, old.available_until,
    old.publisher_type, old.publisher_role, old.sublet_consent_at, old.seasonal_cause
  ) is not null then
    return null; -- ya estaba publicado sin cumplir (anterior a estas normas): se puede seguir usando
  end if;
  raise exception '%', v_problem using errcode = 'check_violation';
end;
$$;

create trigger listings_rdl_rules
  after insert or update on public.listings
  for each row execute function private.listings_rdl_rules();
