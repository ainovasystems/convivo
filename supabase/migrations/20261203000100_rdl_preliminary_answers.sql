-- =============================================================================
-- RDL 29/2026, bloque 3: ajustes tras las respuestas preliminares del abogado.
--
-- CONTRATOS
--  1. La causa del temporal ya no se acredita subiendo un documento a Hommie
--     (con un tratamiento médico serían datos de salud). Desaparecen la tabla
--     `contract_annexes`, su bucket privado y sus reglas; los anexos que hubiera
--     se borran. El texto del contrato dice solo «Causa: [tipo] en [ciudad];
--     acreditada con justificante entregado al arrendador», y para enviar un
--     temporal el casero marca «He recibido y comprobado el justificante de la
--     causa» (`send_contract` con un tercer argumento; se guarda cuándo).
--  2. Contratos cancelados: a los 30 días de la cancelación se borra el texto
--     (lleva el DNI/NIE y el domicilio de las partes). Los datos sueltos de las
--     partes (`contract_parties`) ya se borraban al cancelar. Queda el registro
--     de la cancelación (estado, quién, cuándo, huella). Los firmados no cambian.
--
-- ANUNCIOS
--  3. Tipo de alquiler elegido por quien publica (`rental_type`): vivienda
--     habitual o vivienda temporal. El temporal necesita fecha de fin, causa y
--     como mucho 12 meses; el habitual puede tener fecha de fin o no.
--     Los publicados se clasifican cuando no hay duda (con causa: temporal; sin
--     fecha de fin: habitual); los demás pasan a pausa hasta que su dueño elija.
--  4. Estancia mínima en días (`min_stay_days`, 32 o más) en vez de meses.
--     La columna `min_stay_months` se queda sin uso (el código anterior la sigue
--     leyendo mientras se publica el nuevo; se quitará más adelante).
--  5. Plazo de 15 días (`rules_deadline`) para completar los publicados que no
--     cumplen las normas (declaración o causa). Pasado el plazo dejan de verse
--     (la regla de lectura lo impone sin depender de ninguna tarea) y su dueño
--     recibe el aviso «listing_hidden», que se da por atendido al completarlo.
--
-- Espejo en la app: src/lib/listings/rdl.ts y src/lib/contracts/*.
-- BORRADOR pendiente de revisión del abogado.
-- =============================================================================

-- =============================================================================
-- 1 · Contrato temporal sin documento
-- =============================================================================
alter table public.contracts
  add column cause_proof_confirmed_at timestamptz,
  add column personal_data_deleted_at timestamptz;

comment on column public.contracts.cause_proof_confirmed_at is
  'Contrato temporal: cuándo marcó el casero «He recibido y comprobado el justificante de la causa» al enviarlo. Hommie no recibe el justificante.';
comment on column public.contracts.personal_data_deleted_at is
  'Contrato cancelado: cuándo se borró su texto (con el DNI/NIE y el domicilio de las partes), a los 30 días de la cancelación.';

-- Fuera el anexo: reglas de Storage, tabla y bucket.
drop policy if exists contract_annexes_storage_select on storage.objects;
drop policy if exists contract_annexes_storage_insert on storage.objects;
drop policy if exists contract_annexes_storage_delete on storage.objects;
drop function if exists private.contract_annex_access(text, boolean);
drop table if exists public.contract_annexes;
drop function if exists private.contract_annexes_before_write();

-- Ficheros y bucket. Supabase no deja borrarlos con SQL salvo con este permiso
-- de la transacción; si aun así lo impide, el bucket queda vacío y sin reglas
-- (nadie puede leer ni subir nada en él).
do $$
begin
  perform set_config('storage.allow_delete_query', 'true', true);
  delete from storage.objects where bucket_id = 'contract-annexes';
  delete from storage.buckets where id = 'contract-annexes';
exception when others then
  raise notice 'No se pudo borrar el bucket contract-annexes con SQL: %', sqlerrm;
end;
$$;

-- El texto de un temporal dice cómo se acredita la causa.
create function private.contract_cause_text_ok(p_kind text, p_document_text text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select not private.contract_kind_is_seasonal(p_kind)
      or position('acreditada con justificante entregado al arrendador' in coalesce(p_document_text, '')) > 0;
$$;

drop function public.send_contract(uuid, text);
create function public.send_contract(p_contract_id uuid, p_document_text text, p_cause_proof_checked boolean default false)
returns public.contracts
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_contract public.contracts%rowtype;
  v_hash text;
  v_party public.contract_parties%rowtype;
  v_seasonal boolean;
begin
  select * into v_contract from public.contracts where id = p_contract_id for update;
  if v_contract.id is null or v_contract.landlord_id <> (select auth.uid()) then
    raise exception 'Contrato no encontrado' using errcode = 'no_data_found';
  end if;
  if v_contract.status <> 'draft' then
    raise exception 'Este contrato ya se envió' using errcode = 'check_violation';
  end if;
  if v_contract.kind::text = 'room' then
    raise exception 'Esa plantilla ya no existe: elige vivienda habitual o vivienda temporal' using errcode = 'check_violation';
  end if;
  if p_document_text is null or char_length(btrim(p_document_text)) < 500 then
    raise exception 'El texto del contrato está incompleto' using errcode = 'check_violation';
  end if;
  if coalesce(v_contract.terms ->> 'landlord_name', '') = '' or coalesce(v_contract.terms ->> 'tenant_name', '') = '' then
    raise exception 'Faltan los nombres completos de las partes' using errcode = 'check_violation';
  end if;
  if not private.contract_parties_complete(p_contract_id) then
    raise exception 'Faltan el DNI/NIE, el domicilio o el email de alguna de las partes' using errcode = 'check_violation';
  end if;
  for v_party in select * from public.contract_parties where contract_id = p_contract_id loop
    if position(v_party.id_number in p_document_text) = 0 or position(v_party.address in p_document_text) = 0 then
      raise exception 'El texto del contrato no lleva los datos de las partes. Recarga la página.' using errcode = 'check_violation';
    end if;
  end loop;
  v_seasonal := private.contract_kind_is_seasonal(v_contract.kind::text);
  if v_seasonal and not coalesce(p_cause_proof_checked, false) then
    raise exception 'Marca «He recibido y comprobado el justificante de la causa» antes de enviarlo' using errcode = 'check_violation';
  end if;
  if not private.contract_cause_text_ok(v_contract.kind::text, p_document_text) then
    raise exception 'El texto del contrato no dice cómo se acredita la causa. Recarga la página.' using errcode = 'check_violation';
  end if;

  v_hash := encode(extensions.digest(convert_to(p_document_text, 'UTF8'), 'sha256'), 'hex');
  perform set_config('convivo.contract_rpc', 'on', true);
  update public.contracts
     set status = 'sent', document_text = p_document_text, document_hash = v_hash, sent_at = now(),
         cause_proof_confirmed_at = case when v_seasonal then now() end
   where id = p_contract_id
  returning * into v_contract;

  insert into public.notifications (user_id, kind, title, body, url)
  values (v_contract.tenant_id, 'contract_to_sign', 'Tienes un contrato para firmar',
          'Revísalo con calma antes de firmar. Si algo no te cuadra, coméntalo en la conversación.',
          '/contratos/' || v_contract.id);
  return v_contract;
end;
$$;
revoke execute on function public.send_contract(uuid, text, boolean) from public, anon;
grant execute on function public.send_contract(uuid, text, boolean) to authenticated;

-- =============================================================================
-- 2 · Contratos cancelados: el texto se borra a los 30 días
-- =============================================================================
-- Igual que antes, más una excepción: la limpieza de los 30 días puede vaciar el
-- texto de un cancelado (y solo eso).
create or replace function private.contracts_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(current_setting('convivo.contract_purge', true), '') = 'on'
     and old.status = 'cancelled' and new.status = 'cancelled'
     and new.document_text is null
     and new.terms = old.terms and new.kind = old.kind
     and new.document_hash is not distinct from old.document_hash then
    return new;
  end if;
  if coalesce(current_setting('convivo.anonymizing', true), '') = 'on'
     and new.document_text is not distinct from old.document_text
     and new.terms = old.terms and new.status = old.status then
    return new;
  end if;
  if old.status in ('signed', 'cancelled') then
    raise exception 'Un contrato firmado o cancelado no se puede modificar' using errcode = 'check_violation';
  end if;
  if coalesce(current_setting('convivo.contract_rpc', true), '') <> 'on' then
    if old.status <> 'draft' then
      raise exception 'El contrato ya se ha enviado: no se puede editar. Cancélalo y prepara otro.' using errcode = 'check_violation';
    end if;
    if private.contract_kind_is_room(new.kind::text) <> private.contract_kind_is_room(old.kind::text) then
      raise exception 'El tipo de contrato no corresponde al anuncio' using errcode = 'check_violation';
    end if;
    if new.kind::text = 'room' and old.kind::text <> 'room' then
      raise exception 'Esa plantilla ya no existe: elige vivienda habitual o vivienda temporal' using errcode = 'check_violation';
    end if;
    -- Estas dos las pone solo la BD.
    new.cause_proof_confirmed_at := old.cause_proof_confirmed_at;
    new.personal_data_deleted_at := old.personal_data_deleted_at;
  end if;
  return new;
end;
$$;

-- Borra el texto (y lo que quedara de los datos de las partes) de los
-- contratos cancelados hace más de 30 días. Devuelve cuántos ha limpiado.
create function private.purge_cancelled_contracts()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  delete from public.contract_parties p
   using public.contracts c
   where c.id = p.contract_id and c.status = 'cancelled';
  perform set_config('convivo.contract_purge', 'on', true);
  update public.contracts
     set document_text = null, personal_data_deleted_at = now()
   where status = 'cancelled'
     and personal_data_deleted_at is null
     and coalesce(cancelled_at, updated_at) < now() - interval '30 days';
  get diagnostics v_count = row_count;
  perform set_config('convivo.contract_purge', 'off', true);
  return v_count;
end;
$$;
revoke execute on function private.purge_cancelled_contracts() from public, anon, authenticated;

create index contracts_cancelled_purge_idx on public.contracts (cancelled_at)
  where status = 'cancelled' and personal_data_deleted_at is null;

-- La tarea diaria lo llama (solo service_role). Además, la lista y el contador
-- de «Avisos» también lo hacen (ver más abajo), para no depender solo de ella.
create function public.contracts_purge_run()
returns integer
language sql
security definer
set search_path = ''
as $$
  select private.purge_cancelled_contracts();
$$;
revoke execute on function public.contracts_purge_run() from public, anon, authenticated;
grant execute on function public.contracts_purge_run() to service_role;

-- =============================================================================
-- 3 y 4 · Anuncios: tipo de alquiler y estancia mínima en días
-- =============================================================================
alter table public.listings
  add column rental_type text
    constraint listings_rental_type_valid check (rental_type in ('habitual', 'seasonal')),
  add column min_stay_days smallint
    constraint listings_min_stay_days_range check (min_stay_days between 1 and 1830),
  add column rules_deadline timestamptz;

comment on column public.listings.rental_type is 'Lo elige quien publica: vivienda habitual (habitual) o vivienda temporal (seasonal). Nulo en los «busco».';
comment on column public.listings.min_stay_days is 'Estancia mínima en días (32 o más para publicar). Sustituye a min_stay_months.';
comment on column public.listings.rules_deadline is 'Hasta cuándo puede seguir publicado un anuncio anterior a las normas sin completarlas. Pasado el plazo no se ve. Lo pone y lo quita solo la BD.';
comment on column public.listings.min_stay_months is 'SIN USO desde el bloque 3 del RDL 29/2026 (ver min_stay_days). Se quitará.';

alter table public.listings drop constraint listings_rdl_fields_not_seeking;
alter table public.listings drop constraint listings_cause_only_temporal;
alter table public.listings drop constraint listings_min_stay_months;

alter table public.listings
  add constraint listings_rdl_fields_not_seeking check (
    kind <> 'seeking'
    or (publisher_type is null and publisher_role is null and sublet_consent_at is null
        and seasonal_cause is null and rental_type is null and min_stay_days is null)
  ),
  -- La causa solo tiene sentido en un temporal.
  add constraint listings_cause_only_temporal check (seasonal_cause is null or rental_type = 'seasonal');

-- Estancia mínima: de meses a días (2 meses = 60 días). Los cerrados no se tocan
-- (son definitivos).
update public.listings
   set min_stay_days = greatest(32, min_stay_months * 30)
 where min_stay_months is not null and kind <> 'seeking' and status <> 'closed';

alter table public.listings
  add constraint listings_min_stay_days check (status <> 'active' or min_stay_days is null or min_stay_days >= 32);

-- Qué impide publicar una habitación o un piso (null si nada).
drop function private.listing_rdl_problem(
  public.listing_kind, public.rental_term, date, date, text, text, timestamptz, text
);
create function private.listing_rdl_problem(
  p_kind public.listing_kind,
  p_rental_type text,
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
    when p_rental_type is null then 'Elige si es vivienda habitual o vivienda temporal'
    when p_rental_type = 'seasonal' and (p_rental_term = 'indefinite' or p_available_until is null)
      then 'Un alquiler temporal necesita fecha de fin (de 32 días a 12 meses)'
    when p_rental_type = 'seasonal' and p_seasonal_cause is null
      then 'Un alquiler temporal necesita su causa (estudios, trabajo, tratamiento médico, obras u otra)'
    when p_rental_type = 'seasonal' and p_available_until > (p_available_from + interval '12 months')::date
      then 'Un alquiler temporal dura como mucho 12 meses: publícalo como vivienda habitual'
  end;
$$;
grant execute on function private.listing_rdl_problem(
  public.listing_kind, text, public.rental_term, date, date, text, text, timestamptz, text
) to authenticated, service_role;

create function private.listing_problem(p public.listings)
returns text
language sql
immutable
set search_path = ''
as $$
  select private.listing_rdl_problem(
    p.kind, p.rental_type, p.rental_term, p.available_from, p.available_until,
    p.publisher_type, p.publisher_role, p.sublet_consent_at, p.seasonal_cause
  );
$$;
grant execute on function private.listing_problem(public.listings) to authenticated, service_role;

-- Misma regla que antes (se comprueba después de los CHECK; un publicado que ya
-- no cumplía se puede seguir usando mientras siga publicado), con el tipo.
create or replace function private.listings_rdl_rules()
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
  v_problem := private.listing_problem(new);
  if v_problem is null then
    return null;
  end if;
  if tg_op = 'UPDATE' and old.status = 'active' and private.listing_problem(old) is not null then
    return null; -- ya estaba publicado sin cumplir (anterior a estas normas): se puede seguir usando
  end if;
  raise exception '%', v_problem using errcode = 'check_violation';
end;
$$;

-- =============================================================================
-- 5 · Plazo de 15 días para completar los anuncios anteriores a las normas
-- =============================================================================
-- El plazo lo pone y lo quita la BD: el usuario no lo puede cambiar. Desaparece
-- en cuanto el anuncio cumple. Se nombra con «t» para ejecutarse después del
-- trigger de la casilla de realquiler (los BEFORE van por orden alfabético).
create function private.listings_track_rules_deadline()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null then
    if tg_op = 'INSERT' then
      new.rules_deadline := null;
    else
      new.rules_deadline := old.rules_deadline;
    end if;
  end if;
  if new.rules_deadline is not null and private.listing_problem(new) is null then
    new.rules_deadline := null;
  end if;
  return new;
end;
$$;
create trigger listings_track_rules_deadline
  before insert or update on public.listings
  for each row execute function private.listings_track_rules_deadline();

-- Pasado el plazo, el anuncio no se ve (su dueño sí lo ve, por su propia regla).
drop policy listings_select_active on public.listings;
create policy listings_select_active on public.listings
  for select to anon, authenticated
  using (status = 'active' and (rules_deadline is null or rules_deadline > now()));

-- Tampoco se puede mostrar interés en un anuncio oculto.
create function private.listing_hidden_by_rules(p_listing_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.listings
     where id = p_listing_id and rules_deadline is not null and rules_deadline <= now()
  );
$$;

create function private.interests_hidden_listing_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.listing_hidden_by_rules(new.listing_id) then
    raise exception 'Este anuncio no está disponible ahora mismo' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger interests_hidden_listing_guard
  before insert on public.interests
  for each row execute function private.interests_hidden_listing_guard();

-- -----------------------------------------------------------------------------
-- Clasificación de los anuncios ya publicados (o pausados).
-- -----------------------------------------------------------------------------
-- Sin duda posible: con causa, temporal; sin fecha de fin, habitual (un
-- temporal tiene que tener fecha de fin).
update public.listings
   set rental_type = case when seasonal_cause is not null then 'seasonal' else 'habitual' end
 where kind <> 'seeking' and status in ('active', 'paused') and rental_type is null
   and (seasonal_cause is not null or rental_term = 'indefinite');

-- Con fecha de fin y sin causa puede ser cualquiera de los dos: a pausa hasta
-- que su dueño elija.
do $$
declare
  v_count integer;
begin
  update public.listings
     set status = 'paused'
   where kind <> 'seeking' and status = 'active' and rental_type is null;
  get diagnostics v_count = row_count;
  raise notice 'Anuncios pausados por no tener tipo (habitual o temporal): %', v_count;
end;
$$;

-- Los publicados que siguen sin cumplir (sin declaración, sin causa…): 15 días.
do $$
declare
  v_count integer;
begin
  update public.listings l
     set rules_deadline = now() + interval '15 days'
   where l.kind <> 'seeking' and l.status = 'active' and l.rules_deadline is null
     and private.listing_problem(l) is not null;
  get diagnostics v_count = row_count;
  raise notice 'Anuncios con 15 días para completarse: %', v_count;
end;
$$;

-- -----------------------------------------------------------------------------
-- Aviso «Tu anuncio ya no se ve» (pide acción: completarlo).
-- -----------------------------------------------------------------------------
alter table public.notifications drop constraint notifications_kind;
alter table public.notifications
  add constraint notifications_kind check (kind in (
    'review_window_opened', 'review_window_closing', 'report_decision', 'content_removed',
    'contract_to_sign', 'contract_signed', 'contract_cancelled', 'contract_details_needed',
    'inventory_to_confirm', 'inventory_confirmed',
    'deposit_recorded', 'deposit_keys_declared', 'deposit_keys_confirmed',
    'deposit_return_closing', 'deposit_return_overdue',
    'deposit_return_marked', 'deposit_return_confirmed', 'deposit_return_disputed',
    'deposit_keys_reminder', 'deposit_keys_unconfirmed_due',
    'settlement_sent', 'settlement_answered', 'settlement_reopened', 'settlement_to_confirm', 'settlement_locked',
    'stay_to_close', 'review_hidden', 'review_restored', 'listing_hidden'
  ));

create or replace function private.notification_needs_action(p_kind text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_kind in (
    'contract_to_sign', 'contract_details_needed',
    'inventory_to_confirm',
    'deposit_keys_declared', 'deposit_keys_reminder', 'deposit_keys_unconfirmed_due',
    'deposit_return_closing', 'deposit_return_overdue',
    'deposit_return_marked', 'deposit_return_disputed',
    'settlement_sent', 'settlement_answered', 'settlement_to_confirm',
    'stay_to_close', 'listing_hidden'
  );
$$;

-- Crea, si falta, el aviso de cada anuncio suyo que ha dejado de verse por no
-- completarse a tiempo. Una vez por anuncio y plazo.
create function private.sync_listing_hidden_notices(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_user is null or not exists (
    select 1 from public.listings l
     where l.owner_id = p_user and l.status = 'active' and l.rules_deadline <= now()
  ) then
    return;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('listing_hidden:' || p_user::text, 0));
  insert into public.notifications (user_id, kind, title, body, url)
  select p_user, 'listing_hidden', left(format('Tu anuncio «%s» ya no se ve en Hommie', l.title), 200),
         left(format('Han pasado 15 días sin completar lo que piden las normas nuevas de los anuncios: %s. Edítalo y complétalo: volverá a verse en cuanto lo guardes.',
                     lower(left(private.listing_problem(l), 1)) || substr(private.listing_problem(l), 2)), 1000),
         '/publicar/' || l.id || '?paso=datos'
    from public.listings l
   where l.owner_id = p_user and l.status = 'active' and l.rules_deadline <= now()
     and not exists (
       select 1 from public.notifications n
        where n.user_id = p_user and n.kind = 'listing_hidden'
          and n.url = '/publicar/' || l.id || '?paso=datos'
          and n.created_at >= l.rules_deadline
     );
end;
$$;
revoke execute on function private.sync_listing_hidden_notices(uuid) from public, anon, authenticated;

-- Atendido: cuando el anuncio cumple (el plazo desaparece) o deja de estar publicado.
create function private.listings_resolve_notifications()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.rules_deadline is not null and (new.rules_deadline is null or new.status <> 'active') then
    perform private.resolve_notifications(new.owner_id, '/publicar/' || new.id || '?paso=datos', array['listing_hidden']);
  end if;
  return null;
end;
$$;
create trigger listings_resolve_notifications
  after update on public.listings
  for each row execute function private.listings_resolve_notifications();

-- La lista y el contador de «Avisos» ponen al día también estos avisos y
-- limpian los contratos cancelados hace más de 30 días. Misma firma y resultado.
create or replace function public.my_notifications(p_limit integer default 60)
returns table (
  id uuid, kind text, title text, body text, url text,
  created_at timestamptz, read_at timestamptz, resolved_at timestamptz,
  needs_action boolean, pending boolean
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform private.sync_stay_end_notices((select auth.uid()));
  perform private.sync_listing_hidden_notices((select auth.uid()));
  perform private.purge_cancelled_contracts();
  return query
  select n.id, n.kind, n.title, n.body, n.url, n.created_at, n.read_at, n.resolved_at,
         private.notification_needs_action(n.kind) and n.resolved_at is null,
         n.resolved_at is null and (private.notification_needs_action(n.kind) or n.read_at is null)
    from public.notifications n
   where n.user_id = (select auth.uid())
   order by (n.resolved_at is null and (private.notification_needs_action(n.kind) or n.read_at is null)) desc, n.created_at desc
   limit least(greatest(coalesce(p_limit, 60), 1), 200);
end;
$$;

create or replace function public.my_notification_count()
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform private.sync_stay_end_notices((select auth.uid()));
  perform private.sync_listing_hidden_notices((select auth.uid()));
  perform private.purge_cancelled_contracts();
  return (
    select count(*)::int
      from public.notifications n
     where n.user_id = (select auth.uid())
       and n.resolved_at is null
       and (private.notification_needs_action(n.kind) or n.read_at is null)
  );
end;
$$;
