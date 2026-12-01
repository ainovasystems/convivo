-- =============================================================================
-- Contratos y fianza: adaptación al RDL 29/2026 (bloque 1 de 2).
--
--  * Tipos de contrato: vivienda HABITUAL o TEMPORAL, para piso entero y para
--    habitación. La plantilla de habitación basada en el Código Civil ('room')
--    desaparece: solo queda para los contratos que ya existían. Un borrador
--    antiguo de tipo 'room' se puede pasar a uno de los nuevos, pero no enviar.
--  * Datos de cada parte (DNI/NIE, domicilio a efectos de notificaciones y
--    email) en una tabla aparte, `contract_parties`, que SOLO leen las dos
--    partes de ese contrato (ni siquiera los admins). Cada parte escribe los
--    suyos, solo mientras el contrato está en borrador. Se guarda el número,
--    nunca la imagen del documento.
--  * El texto que se envía a firmar tiene que llevar esos datos (se comprueba
--    aquí), así que quedan cubiertos por la huella SHA-256.
--  * Contrato temporal: el documento que acredita la causa va como anexo
--    privado (tabla `contract_annexes` y bucket privado `contract-annexes`); su
--    huella tiene que figurar en el texto enviado.
--  * El texto de los contratos (con DNI) ya no lo leen los admins.
--  * Aviso `contract_details_needed` a la parte arrendataria: completa tus datos.
--
-- Compatible con el código anterior mientras se publica el nuevo (decisión 79):
-- solo añade valores, tablas y comprobaciones. Lo único que el código anterior
-- deja de poder hacer es ENVIAR o FIRMAR un contrato sin los datos de las partes,
-- que es justo lo que este bloque cambia.
-- =============================================================================

-- Los valores nuevos solo se usan comparando como texto dentro de funciones, así
-- que la migración puede aplicarse en una sola transacción.
alter type public.contract_kind add value if not exists 'room_habitual';
alter type public.contract_kind add value if not exists 'room_seasonal';

create function private.contract_kind_is_room(p_kind text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_kind in ('room', 'room_habitual', 'room_seasonal');
$$;

create function private.contract_kind_is_seasonal(p_kind text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_kind in ('flat_seasonal', 'room_seasonal');
$$;

-- DNI (8 cifras y letra) o NIE (X, Y o Z, 7 cifras y letra), con la letra de
-- control correcta. Se guarda normalizado: mayúsculas, sin espacios ni guiones.
create function private.valid_spanish_id(p_value text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_letters constant text := 'TRWAGMYFPDXBNJZSQVHLCKE';
  v_number bigint;
begin
  if p_value is null or p_value !~ '^([0-9]{8}|[XYZ][0-9]{7})[A-Z]$' then
    return false;
  end if;
  v_number := translate(substr(p_value, 1, 8), 'XYZ', '012')::bigint;
  return substr(v_letters, (v_number % 23)::int + 1, 1) = substr(p_value, 9, 1);
end;
$$;

-- -----------------------------------------------------------------------------
-- Alta y cambios del contrato: el tipo tiene que corresponder al anuncio
-- (habitación o piso), ahora con los tipos nuevos.
-- -----------------------------------------------------------------------------
create or replace function private.contracts_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_interest public.interests%rowtype;
  v_listing public.listings%rowtype;
begin
  select * into v_interest from public.interests where id = new.interest_id;
  select * into v_listing from public.listings where id = v_interest.listing_id;
  if v_interest.id is null or v_interest.status <> 'accepted' then
    raise exception 'Solo se puede preparar un contrato cuando el interés está aceptado' using errcode = 'check_violation';
  end if;
  if v_listing.kind not in ('room', 'flat') then
    raise exception 'Solo hay contratos para habitaciones y pisos' using errcode = 'check_violation';
  end if;
  if new.landlord_id <> v_listing.owner_id or new.tenant_id <> v_interest.from_user or new.listing_id <> v_listing.id then
    raise exception 'El contrato tiene que ser entre el anunciante y la persona interesada' using errcode = 'check_violation';
  end if;
  if (v_listing.kind = 'room') <> private.contract_kind_is_room(new.kind::text) then
    raise exception 'El tipo de contrato no corresponde al anuncio' using errcode = 'check_violation';
  end if;
  new.status := 'draft';
  new.document_text := null;
  new.document_hash := null;
  new.sent_at := null;
  new.landlord_signed_at := null;
  new.landlord_signature := null;
  new.tenant_signed_at := null;
  new.tenant_signature := null;
  new.signed_at := null;
  new.stay_id := null;
  return new;
end;
$$;

create or replace function private.contracts_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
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
  end if;
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- Datos de las partes (DNI/NIE, domicilio y email). Solo los ven las dos partes.
-- -----------------------------------------------------------------------------
create table public.contract_parties (
  contract_id uuid not null references public.contracts (id) on delete cascade,
  role text not null constraint contract_parties_role check (role in ('landlord', 'tenant')),
  user_id uuid not null references public.profiles (id),
  id_number text not null constraint contract_parties_id_number check (private.valid_spanish_id(id_number)),
  address text not null constraint contract_parties_address check (char_length(btrim(address)) between 10 and 300),
  email text not null constraint contract_parties_email check (
    char_length(email) <= 254 and email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
  ),
  updated_at timestamptz not null default now(),
  primary key (contract_id, role)
);
create index contract_parties_user_idx on public.contract_parties (user_id);

comment on table public.contract_parties is
  'DNI/NIE, domicilio a efectos de notificaciones y email de cada parte de un contrato. Solo los leen las dos partes; nunca la imagen del documento.';

create function private.contract_parties_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_contract public.contracts%rowtype;
begin
  select * into v_contract from public.contracts where id = new.contract_id;
  if v_contract.id is null then
    raise exception 'Contrato no encontrado' using errcode = 'no_data_found';
  end if;
  if tg_op = 'UPDATE' and (new.contract_id <> old.contract_id or new.role <> old.role or new.user_id <> old.user_id) then
    raise exception 'No se puede cambiar de quién son estos datos' using errcode = 'check_violation';
  end if;
  if v_contract.status <> 'draft' then
    raise exception 'El contrato ya se ha enviado: tus datos ya no se pueden cambiar' using errcode = 'check_violation';
  end if;
  if new.user_id is distinct from (case new.role when 'landlord' then v_contract.landlord_id else v_contract.tenant_id end) then
    raise exception 'Solo cada parte puede escribir sus propios datos' using errcode = 'check_violation';
  end if;
  if (select auth.uid()) is not null and (select auth.uid()) <> new.user_id then
    raise exception 'Solo cada parte puede escribir sus propios datos' using errcode = 'check_violation';
  end if;
  new.id_number := upper(regexp_replace(new.id_number, '[^0-9A-Za-z]', '', 'g'));
  new.address := btrim(new.address);
  new.email := lower(btrim(new.email));
  new.updated_at := now();
  return new;
end;
$$;
create trigger contract_parties_before_write
  before insert or update on public.contract_parties
  for each row execute function private.contract_parties_before_write();

-- Cuando la parte arrendataria completa sus datos, su aviso queda atendido.
create function private.contract_parties_after_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role = 'tenant' then
    perform private.resolve_notifications(new.user_id, '/contratos/' || new.contract_id, array['contract_details_needed']);
  end if;
  return null;
end;
$$;
create trigger contract_parties_after_write
  after insert or update on public.contract_parties
  for each row execute function private.contract_parties_after_write();

alter table public.contract_parties enable row level security;
revoke all on public.contract_parties from anon, authenticated;
grant select on public.contract_parties to authenticated;
grant insert (contract_id, role, user_id, id_number, address, email) on public.contract_parties to authenticated;
-- El «upsert» de la API también escribe las columnas clave: el trigger impide cambiarlas.
grant update (contract_id, role, user_id, id_number, address, email) on public.contract_parties to authenticated;

-- Sin `is_admin()`: estos datos solo los ven las dos partes.
create policy contract_parties_select_party on public.contract_parties
  for select to authenticated
  using ((select private.is_contract_party(contract_id)));

create policy contract_parties_insert_own on public.contract_parties
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy contract_parties_update_own on public.contract_parties
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ¿Están completos los datos de las dos partes?
create function private.contract_parties_complete(p_contract_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) = 2 from public.contract_parties where contract_id = p_contract_id;
$$;

-- -----------------------------------------------------------------------------
-- Anexo del contrato temporal: el documento que acredita la causa.
-- -----------------------------------------------------------------------------
create table public.contract_annexes (
  contract_id uuid primary key references public.contracts (id) on delete cascade,
  path text not null,
  file_name text not null constraint contract_annexes_file_name check (char_length(file_name) between 1 and 120),
  mime_type text not null constraint contract_annexes_mime check (mime_type in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  size_bytes integer not null constraint contract_annexes_size check (size_bytes between 1 and 2621440),
  sha256 text not null constraint contract_annexes_sha256 check (sha256 ~ '^[0-9a-f]{64}$'),
  uploaded_by uuid not null references public.profiles (id),
  uploaded_at timestamptz not null default now(),
  constraint contract_annexes_own_folder check (split_part(path, '/', 1) = contract_id::text)
);

comment on table public.contract_annexes is
  'Documento que acredita la causa de un contrato temporal. Privado: solo lo ven las dos partes. Su huella figura en el texto firmado.';

create function private.contract_annexes_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_contract_id uuid;
  v_contract public.contracts%rowtype;
begin
  if tg_op = 'DELETE' then
    v_contract_id := old.contract_id;
  else
    v_contract_id := new.contract_id;
  end if;
  select * into v_contract from public.contracts where id = v_contract_id;
  if v_contract.id is not null and v_contract.status <> 'draft'
     and coalesce(current_setting('convivo.anonymizing', true), '') <> 'on' then
    raise exception 'El contrato ya se ha enviado: el anexo ya no se puede cambiar' using errcode = 'check_violation';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  if tg_op = 'UPDATE' and new.contract_id <> old.contract_id then
    raise exception 'No se puede mover el anexo a otro contrato' using errcode = 'check_violation';
  end if;
  new.uploaded_by := coalesce((select auth.uid()), new.uploaded_by);
  new.uploaded_at := now();
  return new;
end;
$$;
create trigger contract_annexes_before_write
  before insert or update or delete on public.contract_annexes
  for each row execute function private.contract_annexes_before_write();

alter table public.contract_annexes enable row level security;
revoke all on public.contract_annexes from anon, authenticated;
grant select, delete on public.contract_annexes to authenticated;
grant insert (contract_id, path, file_name, mime_type, size_bytes, sha256, uploaded_by) on public.contract_annexes to authenticated;
grant update (contract_id, path, file_name, mime_type, size_bytes, sha256, uploaded_by) on public.contract_annexes to authenticated;

create policy contract_annexes_select_party on public.contract_annexes
  for select to authenticated
  using ((select private.is_contract_party(contract_id)));

create policy contract_annexes_insert_party on public.contract_annexes
  for insert to authenticated
  with check ((select private.is_contract_party(contract_id)));

create policy contract_annexes_update_party on public.contract_annexes
  for update to authenticated
  using ((select private.is_contract_party(contract_id)))
  with check ((select private.is_contract_party(contract_id)));

create policy contract_annexes_delete_party on public.contract_annexes
  for delete to authenticated
  using ((select private.is_contract_party(contract_id)));

-- Bucket privado del anexo: {contract_id}/{uuid}.{pdf|jpg|png|webp}. Leen las dos
-- partes; suben y borran las dos partes solo con el contrato en borrador.
create function private.contract_annex_access(p_name text, p_write boolean)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uuid constant text := '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
begin
  if p_name is null or p_name !~ ('^' || v_uuid || '/' || v_uuid || '\.(pdf|jpg|png|webp)$') then
    return false;
  end if;
  return exists (
    select 1 from public.contracts c
     where c.id = split_part(p_name, '/', 1)::uuid
       and (select auth.uid()) in (c.landlord_id, c.tenant_id)
       and (not p_write or c.status = 'draft')
  );
end;
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('contract-annexes', 'contract-annexes', false, 2621440,
        array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy contract_annexes_storage_select on storage.objects
  for select to authenticated
  using (bucket_id = 'contract-annexes' and (select private.contract_annex_access(name, false)));

create policy contract_annexes_storage_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'contract-annexes' and (select private.contract_annex_access(name, true)));

create policy contract_annexes_storage_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'contract-annexes' and (select private.contract_annex_access(name, true)));

-- -----------------------------------------------------------------------------
-- El texto del contrato lleva DNI/NIE: solo lo leen las dos partes.
-- -----------------------------------------------------------------------------
drop policy contracts_select_party on public.contracts;
create policy contracts_select_party on public.contracts
  for select to authenticated
  using ((select auth.uid()) in (landlord_id, tenant_id));

-- -----------------------------------------------------------------------------
-- Avisos: «Completa tus datos para el contrato».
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
    'stay_to_close', 'review_hidden', 'review_restored'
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
    'stay_to_close'
  );
$$;

create function private.contracts_after_insert_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_landlord text;
begin
  select display_name into v_landlord from public.profiles where id = new.landlord_id;
  insert into public.notifications (user_id, kind, title, body, url)
  values (new.tenant_id, 'contract_details_needed', 'Completa tus datos para el contrato',
          coalesce(v_landlord, 'Tu casero') || ' está preparando el contrato. Para poder enviártelo a firmar hace falta tu DNI/NIE, tu domicilio y tu email.',
          '/contratos/' || new.id);
  return null;
end;
$$;
create trigger contracts_after_insert_notify
  after insert on public.contracts
  for each row execute function private.contracts_after_insert_notify();

create or replace function private.contracts_resolve_notifications()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url constant text := '/contratos/' || new.id;
begin
  if new.landlord_signed_at is not null and old.landlord_signed_at is null then
    perform private.resolve_notifications(new.landlord_id, v_url, array['contract_to_sign']);
  end if;
  if new.tenant_signed_at is not null and old.tenant_signed_at is null then
    perform private.resolve_notifications(new.tenant_id, v_url, array['contract_to_sign']);
  end if;
  if new.status in ('signed', 'cancelled') and old.status is distinct from new.status then
    perform private.resolve_notifications(new.landlord_id, v_url, array['contract_to_sign']);
    perform private.resolve_notifications(new.tenant_id, v_url, array['contract_to_sign']);
  end if;
  if old.status = 'draft' and new.status <> 'draft' then
    perform private.resolve_notifications(new.tenant_id, v_url, array['contract_details_needed']);
  end if;
  -- Un contrato cancelado ya no necesita los datos de las partes.
  if new.status = 'cancelled' and old.status is distinct from new.status then
    delete from public.contract_parties where contract_id = new.id;
  end if;
  return null;
end;
$$;

create or replace function private.contracts_before_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status <> 'draft' and pg_trigger_depth() < 2 then
    raise exception 'Solo se pueden borrar contratos en borrador' using errcode = 'check_violation';
  end if;
  perform private.resolve_notifications(old.tenant_id, '/contratos/' || old.id, array['contract_details_needed']);
  return old;
end;
$$;

-- -----------------------------------------------------------------------------
-- Enviar a firmar: además de lo de antes, exige los datos de las dos partes (y
-- que figuren en el texto), y en un temporal, el anexo (y su huella en el texto).
-- -----------------------------------------------------------------------------
create or replace function public.send_contract(p_contract_id uuid, p_document_text text)
returns public.contracts
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_contract public.contracts%rowtype;
  v_hash text;
  v_party public.contract_parties%rowtype;
  v_annex public.contract_annexes%rowtype;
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
  if private.contract_kind_is_seasonal(v_contract.kind::text) then
    select * into v_annex from public.contract_annexes where contract_id = p_contract_id;
    if v_annex.contract_id is null then
      raise exception 'Falta el documento que acredita la causa del contrato temporal' using errcode = 'check_violation';
    end if;
    if position(v_annex.sha256 in p_document_text) = 0 then
      raise exception 'El texto del contrato no corresponde al anexo. Recarga la página.' using errcode = 'check_violation';
    end if;
  end if;

  v_hash := encode(extensions.digest(convert_to(p_document_text, 'UTF8'), 'sha256'), 'hex');
  perform set_config('convivo.contract_rpc', 'on', true);
  update public.contracts
     set status = 'sent', document_text = p_document_text, document_hash = v_hash, sent_at = now()
   where id = p_contract_id
  returning * into v_contract;

  insert into public.notifications (user_id, kind, title, body, url)
  values (v_contract.tenant_id, 'contract_to_sign', 'Tienes un contrato para firmar',
          'Revísalo con calma antes de firmar. Si algo no te cuadra, coméntalo en la conversación.',
          '/contratos/' || v_contract.id);
  return v_contract;
end;
$$;

-- -----------------------------------------------------------------------------
-- Firmar: sin los datos de las dos partes no se firma (los contratos enviados
-- con la plantilla anterior se cancelan y se preparan de nuevo).
-- -----------------------------------------------------------------------------
create or replace function public.sign_contract(p_contract_id uuid, p_full_name text, p_document_hash text)
returns public.contracts
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_contract public.contracts%rowtype;
  v_expected text;
  v_stay uuid;
  v_interest public.interests%rowtype;
begin
  select * into v_contract from public.contracts where id = p_contract_id for update;
  if v_contract.id is null or v_actor is null or v_actor not in (v_contract.landlord_id, v_contract.tenant_id) then
    raise exception 'Contrato no encontrado' using errcode = 'no_data_found';
  end if;
  if v_contract.status <> 'sent' then
    raise exception 'Este contrato no está pendiente de firma' using errcode = 'check_violation';
  end if;
  if not private.contract_parties_complete(p_contract_id) then
    raise exception 'Este contrato se preparó con una plantilla anterior y no lleva el DNI/NIE ni el domicilio de las partes. Cancélalo y preparad otro.' using errcode = 'check_violation';
  end if;
  if p_document_hash is distinct from v_contract.document_hash then
    raise exception 'El texto que has leído no coincide con el contrato enviado. Recarga la página.' using errcode = 'check_violation';
  end if;
  v_expected := case when v_actor = v_contract.landlord_id then v_contract.terms ->> 'landlord_name' else v_contract.terms ->> 'tenant_name' end;
  if lower(regexp_replace(btrim(coalesce(p_full_name, '')), '\s+', ' ', 'g')) <> lower(regexp_replace(btrim(v_expected), '\s+', ' ', 'g')) then
    raise exception 'Escribe tu nombre completo tal como aparece en el contrato: %', v_expected using errcode = 'check_violation';
  end if;
  if private.is_blocked_between(v_contract.landlord_id, v_contract.tenant_id) then
    raise exception 'No es posible firmar este contrato' using errcode = 'insufficient_privilege';
  end if;

  perform set_config('convivo.contract_rpc', 'on', true);
  if v_actor = v_contract.landlord_id then
    if v_contract.landlord_signed_at is not null then
      raise exception 'Ya has firmado este contrato' using errcode = 'check_violation';
    end if;
    v_contract.landlord_signed_at := now();
    v_contract.landlord_signature := btrim(p_full_name);
    v_contract.landlord_signed_name := btrim(v_expected);
  else
    if v_contract.tenant_signed_at is not null then
      raise exception 'Ya has firmado este contrato' using errcode = 'check_violation';
    end if;
    v_contract.tenant_signed_at := now();
    v_contract.tenant_signature := btrim(p_full_name);
    v_contract.tenant_signed_name := btrim(v_expected);
  end if;

  if v_contract.landlord_signed_at is not null and v_contract.tenant_signed_at is not null then
    -- Firmado por los dos: estancia confirmada por ambas partes.
    select * into v_interest from public.interests where id = v_contract.interest_id;
    select s.id into v_stay from public.stays s
     where s.listing_id = v_contract.listing_id and s.guest_id = v_contract.tenant_id and s.status in ('proposed', 'active')
     limit 1;
    if v_stay is null then
      insert into public.stays (listing_id, interest_id, host_id, guest_id, start_date, end_date)
      values (v_contract.listing_id, v_contract.interest_id, v_contract.landlord_id, v_contract.tenant_id,
              (v_contract.terms ->> 'start_date')::date, nullif(v_contract.terms ->> 'end_date', '')::date)
      returning id into v_stay;
    end if;
    update public.stays
       set host_confirmed_at = coalesce(host_confirmed_at, v_contract.landlord_signed_at),
           guest_confirmed_at = coalesce(guest_confirmed_at, v_contract.tenant_signed_at),
           status = 'active',
           activated_at = coalesce(activated_at, now())
     where id = v_stay;

    v_contract.status := 'signed';
    v_contract.signed_at := now();
    v_contract.stay_id := v_stay;
    insert into public.notifications (user_id, kind, title, body, url)
    select u, 'contract_signed', 'Contrato firmado por las dos partes',
           'Ya tenéis el contrato firmado y la estancia confirmada. Guarda una copia.', '/contratos/' || v_contract.id
      from unnest(array[v_contract.landlord_id, v_contract.tenant_id]) as u;
  end if;

  update public.contracts
     set landlord_signed_at = v_contract.landlord_signed_at,
         landlord_signature = v_contract.landlord_signature,
         landlord_signed_name = v_contract.landlord_signed_name,
         tenant_signed_at = v_contract.tenant_signed_at,
         tenant_signature = v_contract.tenant_signature,
         tenant_signed_name = v_contract.tenant_signed_name,
         status = v_contract.status,
         signed_at = v_contract.signed_at,
         stay_id = v_contract.stay_id
   where id = p_contract_id
  returning * into v_contract;
  return v_contract;
end;
$$;
