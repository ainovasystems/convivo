-- =============================================================================
-- Endurecimiento de seguridad (revisión de diciembre de 2026). Todo lo de aquí
-- se saltaba llamando directamente a la API de Supabase con la clave pública.
-- Los triggers solo frenan a usuarios de la API (auth.uid() no nulo), salvo
-- donde se dice otra cosa: seed, tareas y service_role pasan.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Storage: cualquiera podía LISTAR los ficheros de todos (fotos de borradores,
--    de anuncios cerrados e identificadores de usuario). Las URL públicas de un
--    bucket público no pasan por RLS: siguen funcionando. Listar, copiar y
--    borrar, solo en la carpeta propia.
-- -----------------------------------------------------------------------------
drop policy listing_photos_select_public on storage.objects;
create policy listing_photos_select_own_folder on storage.objects
  for select to authenticated
  using (bucket_id = 'listing-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy avatars_select_public on storage.objects;
create policy avatars_select_own_folder on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- -----------------------------------------------------------------------------
-- 2. Tope de ficheros por carpeta (antes se podía subir sin fin).
-- -----------------------------------------------------------------------------
create function private.storage_room(p_bucket text, p_name text, p_depth int, p_max int)
returns boolean
language sql
volatile
security definer
set search_path = ''
as $$
  select count(*) < p_max
    from storage.objects o
   where o.bucket_id = p_bucket
     and starts_with(o.name, array_to_string((string_to_array(p_name, '/'))[1:p_depth], '/') || '/');
$$;
revoke execute on function private.storage_room(text, text, int, int) from public;
grant execute on function private.storage_room(text, text, int, int) to authenticated, service_role;

drop policy listing_photos_insert_own_folder on storage.objects;
create policy listing_photos_insert_own_folder on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'listing-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and private.storage_room('listing-photos', name, 1, 500)
  );

drop policy avatars_insert_own_folder on storage.objects;
create policy avatars_insert_own_folder on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and private.storage_room('avatars', name, 1, 20)
  );

-- -----------------------------------------------------------------------------
-- 3. Inventario: una parte podía borrar una foto ya anotada y subir otra con el
--    mismo nombre sin que se anularan las confirmaciones. Una foto anotada en un
--    elemento ya no se puede borrar ni sustituir (primero se quita del elemento,
--    que anula las confirmaciones).
-- -----------------------------------------------------------------------------
create function private.inventory_photo_in_use(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.inventory_items where photos @> array[p_name]);
$$;
revoke execute on function private.inventory_photo_in_use(text) from public;
grant execute on function private.inventory_photo_in_use(text) to authenticated, service_role;

drop policy inventory_photos_insert_party on storage.objects;
create policy inventory_photos_insert_party on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'inventory-photos'
    and (select private.inventory_photo_access(name, true))
    and not private.inventory_photo_in_use(name)
    and private.storage_room('inventory-photos', name, 2, 900)
  );

drop policy inventory_photos_delete_party on storage.objects;
create policy inventory_photos_delete_party on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'inventory-photos'
    and (select private.inventory_photo_access(name, true))
    and not private.inventory_photo_in_use(name)
  );

-- -----------------------------------------------------------------------------
-- 4. Anuncios: la fecha de alta la pone la base de datos (con una fecha futura
--    un anuncio se quedaba arriba para siempre) y hay un tope diario.
-- -----------------------------------------------------------------------------
create function private.listings_server_dates()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    return new;
  end if;
  if (select count(*) from public.listings
       where owner_id = new.owner_id and created_at > now() - interval '1 day') >= 50 then
    raise exception 'Has creado demasiados anuncios hoy. Inténtalo mañana.' using errcode = 'P0429';
  end if;
  new.created_at := now();
  new.published_at := null;
  return new;
end;
$$;
revoke execute on function private.listings_server_dates() from public;
-- «a_»: tiene que ir antes que listings_guard, que rellena published_at.
create trigger listings_a_server_dates
  before insert on public.listings
  for each row execute function private.listings_server_dates();

-- -----------------------------------------------------------------------------
-- 5. Estancias: tope diario de propuestas (se podía llenar de propuestas a otro).
-- -----------------------------------------------------------------------------
create function private.stays_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null and current_setting('convivo.contract_rpc', true) is distinct from 'on' and (
    select count(*) from public.stays
     where proposed_by = (select auth.uid()) and created_at > now() - interval '1 day'
  ) >= 20 then
    raise exception 'Has propuesto demasiadas estancias hoy. Inténtalo mañana.' using errcode = 'P0429';
  end if;
  return new;
end;
$$;
revoke execute on function private.stays_rate_limit() from public;
create trigger stays_rate_limit
  before insert on public.stays
  for each row execute function private.stays_rate_limit();

-- -----------------------------------------------------------------------------
-- 6. Canal público de denuncias: el límite usaba huellas que manda el cliente,
--    así que llamando a la API no había límite. Tope por email real y, para
--    quien no ha entrado, tope global diario. (Vale también para anon.)
-- -----------------------------------------------------------------------------
create function private.legal_notices_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.legal_notices
       where notifier_email = new.notifier_email and created_at > now() - interval '1 day') >= 10
     or ((select auth.uid()) is null and (
       select count(*) from public.legal_notices
        where notifier_user_id is null and created_at > now() - interval '1 day') >= 300) then
    raise exception 'Has enviado muchas notificaciones. Inténtalo de nuevo mañana.' using errcode = 'P0429';
  end if;
  return new;
end;
$$;
revoke execute on function private.legal_notices_rate_limit() from public;
create trigger legal_notices_rate_limit
  before insert on public.legal_notices
  for each row execute function private.legal_notices_rate_limit();

-- -----------------------------------------------------------------------------
-- 7. Texto público: los filtros de datos personales y de discriminación solo
--    estaban en la web. Espejo de src/lib/listings/discrimination.ts (hay un
--    test que compara los dos: si cambias uno, cambia el otro) y de
--    private.contains_personal_data (patrones claros).
-- -----------------------------------------------------------------------------
create function private.is_discriminatory(p_text text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  with t as (
    select btrim(regexp_replace(
             translate(lower(coalesce(p_text, '')), 'áàäâãéèëêíìïîóòöôõúùüûñç', 'aaaaaeeeeiiiiooooouuuunc'),
             '[^a-z0-9]+', ' ', 'g')) as v
  )
  select v ~ '\y(?:solo|solamente|unicamente|exclusivamente|preferiblemente|preferentemente)\s+(?:(?:para|a|de|con)\s+)?(?:(?:gente|personas|chicos|chicas|chicos y chicas|inquilinos|inquilinas|companeros|companeras|estudiantes)\s+)?(?:espanol|espanoles|espanola|espanolas|nacional|nacionales|europeo|europeos|europea|europeas|blanco|blancos|blanca|blancas|payo|payos|paya|payas|cristiano|cristianos|cristiana|cristianas|catolico|catolicos|catolica|catolicas|heterosexual|heterosexuales|hetero|heteros|raza\s+blanca|de\s+raza\s+blanca|sin\s+discapacidad|sin\s+discapacidades|sin\s+minusvalia|sin\s+minusvalias)\y'
      or v ~ '\y(?:no|sin|ni|abstenerse|abstengase|abstenganse|nada de|no se admiten|no admitimos|no aceptamos|no queremos|no se aceptan)\s+(?:(?:para|a|de|con)\s+)?(?:(?:gente|personas|chicos|chicas|chicos y chicas|inquilinos|inquilinas|companeros|companeras|estudiantes)\s+)?(?:extranjero|extranjeros|extranjera|extranjeras|inmigrante|inmigrantes|emigrante|emigrantes|latino|latinos|latina|latinas|sudamericano|sudamericanos|sudamericana|sudamericanas|arabe|arabes|moro|moros|mora|moras|marroqui|marroquies|magrebi|magrebies|africano|africanos|africana|africanas|negro|negros|negra|negras|gitano|gitanos|gitana|gitanas|rumano|rumanos|rumana|rumanas|chino|chinos|china|chinas|asiatico|asiaticos|asiatica|asiaticas|musulman|musulmanes|musulmana|musulmanas|judio|judios|judia|judias|gay|gays|lesbiana|lesbianas|homosexual|homosexuales|trans|transexual|transexuales|personas\s+de\s+color|gente\s+de\s+color|extracomunitario|extracomunitarios|raza\s+negra|raza\s+gitana|raza\s+arabe|etnia\s+gitana|otras\s+razas|otras\s+etnias|discapacitado|discapacitados|discapacitada|discapacitadas|minusvalido|minusvalidos|minusvalida|minusvalidas|invalido|invalidos|invalida|invalidas|con\s+discapacidad|con\s+discapacidades|con\s+minusvalia|con\s+movilidad\s+reducida|en\s+silla\s+de\s+ruedas|con\s+silla\s+de\s+ruedas|sillas\s+de\s+ruedas)\y'
      or v ~ '\y(?:extranjero|extranjeros|extranjera|extranjeras|inmigrante|inmigrantes|emigrante|emigrantes|latino|latinos|latina|latinas|sudamericano|sudamericanos|sudamericana|sudamericanas|arabe|arabes|moro|moros|mora|moras|marroqui|marroquies|magrebi|magrebies|africano|africanos|africana|africanas|negro|negros|negra|negras|gitano|gitanos|gitana|gitanas|rumano|rumanos|rumana|rumanas|chino|chinos|china|chinas|asiatico|asiaticos|asiatica|asiaticas|musulman|musulmanes|musulmana|musulmanas|judio|judios|judia|judias|gay|gays|lesbiana|lesbianas|homosexual|homosexuales|trans|transexual|transexuales|personas\s+de\s+color|gente\s+de\s+color|extracomunitario|extracomunitarios|raza\s+negra|raza\s+gitana|raza\s+arabe|etnia\s+gitana|otras\s+razas|otras\s+etnias|discapacitado|discapacitados|discapacitada|discapacitadas|minusvalido|minusvalidos|minusvalida|minusvalidas|invalido|invalidos|invalida|invalidas|con\s+discapacidad|con\s+discapacidades|con\s+minusvalia|con\s+movilidad\s+reducida|en\s+silla\s+de\s+ruedas|con\s+silla\s+de\s+ruedas|sillas\s+de\s+ruedas)\s+(?:abstenerse|abstenganse|no|ni hablar)\y'
      or v ~ '\y(?:nacionalidad\s+espanola|de\s+nacionalidad|origen\s+espanol|religion\s+catolica|que\s+sean\s+espanoles|raza\s+blanca|raza\s+caucasica|que\s+no\s+tengan\s+discapacidad|que\s+no\s+sean\s+discapacitados)\y'
    from t;
$$;
grant execute on function private.is_discriminatory(text) to authenticated, service_role;

create function private.listings_text_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_text text;
begin
  if (select auth.uid()) is null or new.status not in ('active', 'paused') then
    return null;
  end if;
  if tg_op = 'UPDATE' and old.status <> 'draft' and not (old.status = 'paused' and new.status = 'active')
     and new.title = old.title and new.description = old.description
     and new.neighborhood is not distinct from old.neighborhood and new.zones = old.zones then
    return null;
  end if;
  foreach v_text in array array[new.title, new.description, new.neighborhood, array_to_string(new.zones, ', ')] loop
    if private.is_discriminatory(v_text) then
      raise exception 'No se pueden poner requisitos por origen o nacionalidad, raza o etnia, religión, orientación sexual o discapacidad.'
        using errcode = 'check_violation';
    end if;
    if private.contains_personal_data(v_text) is not null then
      raise exception 'Parece que el texto incluye datos personales (teléfono, email, DNI/NIE o IBAN). El contacto va por el chat de Hommie.'
        using errcode = 'check_violation';
    end if;
  end loop;
  return null;
end;
$$;
create trigger listings_text_rules
  after insert or update on public.listings
  for each row execute function private.listings_text_rules();

create function private.profiles_text_rules()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null and new.bio is distinct from old.bio
     and private.contains_personal_data(new.bio) is not null then
    raise exception 'Parece que el texto incluye datos personales (teléfono, email, DNI/NIE o IBAN). Tu perfil es público.'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger profiles_text_rules
  before update on public.profiles
  for each row execute function private.profiles_text_rules();

-- -----------------------------------------------------------------------------
-- 8. Contratos: fianza, garantía adicional, cláusulas prohibidas y habitación
--    solo en Galicia se comprobaban solo en la web. Se miran al enviar.
-- -----------------------------------------------------------------------------
create function private.contracts_send_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rent numeric;
  v_free text;
begin
  if not (old.status = 'draft' and new.status = 'sent') then
    return new;
  end if;
  v_rent := nullif(new.terms ->> 'monthly_rent', '')::numeric;
  if nullif(new.terms ->> 'deposit', '')::numeric > v_rent then
    raise exception 'La fianza no puede superar una mensualidad' using errcode = 'check_violation';
  end if;
  if coalesce(nullif(new.terms ->> 'additional_guarantee', '')::numeric, 0)
       > coalesce(v_rent, 0) * (case when private.contract_kind_is_seasonal(new.kind::text) then 1 else 2 end) then
    raise exception 'La garantía adicional supera el máximo permitido' using errcode = 'check_violation';
  end if;
  v_free := translate(lower(concat_ws(' · ', new.terms ->> 'house_rules', new.terms ->> 'extra_clauses', new.terms ->> 'bills_note')),
                      'áàäâéèëêíìïîóòöôúùüûñ', 'aaaaeeeeiiiioooouuuun');
  if v_free ~ 'seguro (de )?(impago|alquiler|rentas|arrendamiento)' then
    raise exception 'No se puede exigir al inquilino un seguro de impago (RDL 29/2026)' using errcode = 'check_violation';
  end if;
  if v_free ~ '(gastos|honorarios|costes?) de (gestion|formalizacion)' then
    raise exception 'Los gastos de gestión y formalización son del arrendador (art. 20 LAU)' using errcode = 'check_violation';
  end if;
  if private.contract_kind_is_room(new.kind::text) and exists (
    select 1 from public.listings l
     where l.id = new.listing_id and l.province not in ('A Coruña', 'Lugo', 'Ourense', 'Pontevedra')
  ) then
    raise exception 'El contrato de habitación solo está disponible en Galicia' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
revoke execute on function private.contracts_send_rules() from public;
create trigger contracts_send_rules
  before update on public.contracts
  for each row execute function private.contracts_send_rules();

-- -----------------------------------------------------------------------------
-- 9. Defensa en profundidad: funciones internas peligrosas que ningún usuario
--    necesita ejecutar (el esquema private no está expuesto en la API).
-- -----------------------------------------------------------------------------
revoke execute on function private.anonymize_user(uuid) from public, anon, authenticated;
revoke execute on function private.log_moderation(text, text, uuid, text) from public, anon, authenticated;
revoke execute on function private.flag_listing(public.listings) from public, anon, authenticated;
