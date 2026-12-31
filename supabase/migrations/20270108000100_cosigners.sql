-- =============================================================================
-- Piso entero con varios inquilinos: cada uno firma con sus datos.
--
-- Hay un inquilino principal (contracts.tenant_id), que además lleva el
-- inventario, las llaves y la fianza en la app, y hasta 7 más. Solo pueden ser
-- personas cuyo interés en ese anuncio se aceptó. El casero y el principal no
-- pueden firmar hasta que hayan firmado todos los demás.
-- =============================================================================

create table public.contract_cosigners (
  contract_id uuid not null references public.contracts (id) on delete cascade,
  user_id uuid not null references public.profiles (id),
  full_name text constraint contract_cosigners_name check (char_length(btrim(full_name)) between 3 and 120),
  id_type text not null default 'dni_nie' constraint contract_cosigners_id_type check (id_type in ('dni_nie', 'passport')),
  id_number text,
  address text constraint contract_cosigners_address check (char_length(btrim(address)) between 10 and 300),
  email text constraint contract_cosigners_email check (
    char_length(email) <= 254 and email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
  ),
  signed_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (contract_id, user_id),
  constraint contract_cosigners_id_number check (
    id_number is null or case id_type
      when 'dni_nie' then private.valid_spanish_id(id_number)
      else id_number ~ '^[A-Z0-9]{5,20}$' and id_number ~ '[0-9]'
    end
  )
);
create index contract_cosigners_user_idx on public.contract_cosigners (user_id);

create function private.is_cosigner(p_contract_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.contract_cosigners k where k.contract_id = p_contract_id and k.user_id = (select auth.uid()));
$$;
revoke execute on function private.is_cosigner(uuid) from public;
grant execute on function private.is_cosigner(uuid) to authenticated;

alter table public.contract_cosigners enable row level security;
revoke all on public.contract_cosigners from anon, authenticated;
grant select on public.contract_cosigners to authenticated, service_role;
-- Cada cual ve sus datos; el casero y el inquilino principal, los de todos.
create policy contract_cosigners_read on public.contract_cosigners
  for select to authenticated
  using (user_id = (select auth.uid()) or private.is_contract_party(contract_id));

drop policy contracts_select_party on public.contracts;
create policy contracts_select_party on public.contracts
  for select to authenticated
  using ((select auth.uid()) in (landlord_id, tenant_id) or private.is_cosigner(id));

alter table public.signature_evidence drop constraint signature_evidence_role_check;
alter table public.signature_evidence add constraint signature_evidence_role_check check (role in ('landlord', 'tenant', 'cotenant'));
alter table public.signature_evidence drop constraint signature_evidence_pkey;
alter table public.signature_evidence add primary key (contract_id, user_id);
drop policy signature_evidence_parties on public.signature_evidence;
create policy signature_evidence_parties on public.signature_evidence
  for select to authenticated
  using (user_id = (select auth.uid()) or private.is_contract_party(contract_id));

create function public.add_cosigner(p_contract_id uuid, p_interest_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_c public.contracts%rowtype;
  v_user uuid;
begin
  select * into v_c from public.contracts where id = p_contract_id for update;
  if v_c.id is null or v_c.landlord_id is distinct from (select auth.uid()) then
    raise exception 'Contrato no encontrado' using errcode = 'no_data_found';
  end if;
  if v_c.status <> 'draft' or v_c.kind::text not like 'flat%' then
    raise exception 'Solo se añaden inquilinos al borrador de un piso entero' using errcode = 'check_violation';
  end if;
  select i.from_user into v_user from public.interests i
   where i.id = p_interest_id and i.listing_id = v_c.listing_id and i.status = 'accepted';
  if v_user is null or v_user = v_c.tenant_id then
    raise exception 'Solo se puede añadir a alguien cuyo interés en este anuncio hayas aceptado' using errcode = 'check_violation';
  end if;
  if (select count(*) from public.contract_cosigners where contract_id = p_contract_id) >= 7 then
    raise exception 'Como máximo 8 inquilinos' using errcode = 'check_violation';
  end if;
  insert into public.contract_cosigners (contract_id, user_id) values (p_contract_id, v_user) on conflict do nothing;
  if found then
    insert into public.notifications (user_id, kind, title, body, url)
    values (v_user, 'contract_details_needed', 'Completa tus datos para el contrato',
            'Te han añadido como inquilino en un contrato de piso entero.', '/contratos/' || p_contract_id);
  end if;
end;
$$;
revoke execute on function public.add_cosigner(uuid, uuid) from public, anon;
grant execute on function public.add_cosigner(uuid, uuid) to authenticated;

create function public.remove_cosigner(p_contract_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.contract_cosigners k using public.contracts c
   where k.contract_id = p_contract_id and k.user_id = p_user_id and c.id = k.contract_id
     and c.status = 'draft' and c.landlord_id = (select auth.uid());
  if found then
    update public.notifications set resolved_at = now()
     where user_id = p_user_id and url = '/contratos/' || p_contract_id and resolved_at is null;
  end if;
end;
$$;
revoke execute on function public.remove_cosigner(uuid, uuid) from public, anon;
grant execute on function public.remove_cosigner(uuid, uuid) to authenticated;

create function public.save_cosigner_details(
  p_contract_id uuid, p_full_name text, p_id_type text, p_id_number text, p_address text, p_email text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.contract_cosigners k
     set full_name = btrim(p_full_name), id_type = p_id_type,
         id_number = upper(regexp_replace(p_id_number, '[[:space:].-]', '', 'g')),
         address = btrim(p_address), email = btrim(p_email)
    from public.contracts c
   where k.contract_id = p_contract_id and k.user_id = (select auth.uid()) and c.id = k.contract_id and c.status = 'draft';
  if not found then
    raise exception 'Los datos solo se pueden cambiar mientras el contrato está en borrador' using errcode = 'check_violation';
  end if;
  update public.notifications set resolved_at = now()
   where user_id = (select auth.uid()) and kind = 'contract_details_needed'
     and url = '/contratos/' || p_contract_id and resolved_at is null;
end;
$$;
revoke execute on function public.save_cosigner_details(uuid, text, text, text, text, text) from public, anon;
grant execute on function public.save_cosigner_details(uuid, text, text, text, text, text) to authenticated;

-- Todo lo que el estado del contrato exige o arrastra sobre los demás inquilinos.
create function private.contracts_cosigners()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status = 'draft' and new.status = 'sent' then
    if exists (select 1 from public.contract_cosigners k where k.contract_id = new.id) then
      if new.kind::text not like 'flat%' then
        raise exception 'Varios inquilinos solo en el contrato de piso entero' using errcode = 'check_violation';
      end if;
      if exists (
        select 1 from public.contract_cosigners k
         where k.contract_id = new.id and (
           k.full_name is null or k.id_number is null or k.address is null or k.email is null
           or position(k.full_name in new.document_text) = 0
           or position(k.id_number in new.document_text) = 0
           or position(k.address in new.document_text) = 0
         )
      ) then
        raise exception 'Faltan datos de alguno de los inquilinos en el contrato' using errcode = 'check_violation';
      end if;
      insert into public.notifications (user_id, kind, title, body, url)
      select k.user_id, 'contract_to_sign', 'Tienes un contrato para firmar',
             'Léelo entero antes de firmar.', '/contratos/' || new.id
        from public.contract_cosigners k where k.contract_id = new.id;
    end if;
  end if;
  if ((old.landlord_signed_at is null and new.landlord_signed_at is not null)
      or (old.tenant_signed_at is null and new.tenant_signed_at is not null))
     and exists (select 1 from public.contract_cosigners k where k.contract_id = new.id and k.signed_at is null) then
    raise exception 'Antes tienen que firmar los demás inquilinos' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger contracts_cosigners before update on public.contracts
  for each row execute function private.contracts_cosigners();

create function private.contracts_cosigners_after()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'signed' and new.stay_id is not null then
    insert into public.stay_participants (stay_id, user_id, added_by, confirmed_at)
    select new.stay_id, k.user_id, new.landlord_id, now() from public.contract_cosigners k where k.contract_id = new.id
    on conflict (stay_id, user_id) do update set confirmed_at = coalesce(public.stay_participants.confirmed_at, now());
    if old.status <> 'signed' then
      insert into public.notifications (user_id, kind, title, body, url)
      select k.user_id, 'contract_signed', 'Contrato firmado', 'Ya habéis firmado todos.', '/contratos/' || new.id
        from public.contract_cosigners k where k.contract_id = new.id;
    end if;
  elsif new.status = 'cancelled' and old.status <> 'cancelled' then
    insert into public.notifications (user_id, kind, title, body, url)
    select k.user_id, 'contract_cancelled', 'Contrato cancelado', 'El contrato de piso entero se ha cancelado.', '/contratos'
      from public.contract_cosigners k where k.contract_id = new.id;
    delete from public.contract_cosigners where contract_id = new.id;
  end if;
  return new;
end;
$$;
create trigger contracts_cosigners_after after update of status, stay_id on public.contracts
  for each row execute function private.contracts_cosigners_after();

create function public.sign_cosigner(p_contract_id uuid, p_full_name text, p_document_hash text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_c public.contracts%rowtype;
  v_k public.contract_cosigners%rowtype;
  v_code public.signature_codes%rowtype;
begin
  select * into v_c from public.contracts where id = p_contract_id for update;
  select * into v_k from public.contract_cosigners where contract_id = p_contract_id and user_id = v_actor for update;
  if v_k.user_id is null then
    raise exception 'Contrato no encontrado' using errcode = 'no_data_found';
  end if;
  if v_c.status <> 'sent' then
    raise exception 'Este contrato no está pendiente de firma' using errcode = 'check_violation';
  end if;
  if v_c.document_hash is distinct from p_document_hash then
    raise exception 'El contrato ha cambiado: léelo otra vez antes de firmar' using errcode = 'check_violation';
  end if;
  if lower(regexp_replace(btrim(coalesce(p_full_name, '')), '\s+', ' ', 'g'))
     is distinct from lower(regexp_replace(btrim(v_k.full_name), '\s+', ' ', 'g')) then
    raise exception 'Escribe tu nombre tal como figura en el contrato' using errcode = 'check_violation';
  end if;
  if v_k.signed_at is not null then return; end if;
  select * into v_code from public.signature_codes
   where contract_id = p_contract_id and user_id = v_actor and document_hash = v_c.document_hash
     and verified_at > now() - interval '15 minutes'
   order by verified_at desc limit 1;
  if (select require_code from private.signature_settings) and v_code.id is null then
    raise exception 'Para firmar, escribe el código que te hemos enviado por email' using errcode = 'check_violation';
  end if;
  update public.contract_cosigners set signed_at = now() where contract_id = p_contract_id and user_id = v_actor;
  insert into public.signature_evidence
    (contract_id, role, user_id, signed_at, document_hash, email, code_sent_at, code_verified_at, ip_hash, ua_hash)
  values (p_contract_id, 'cotenant', v_actor, now(), v_c.document_hash,
          v_code.email, v_code.sent_at, v_code.verified_at, v_code.ip_hash, v_code.ua_hash);
  update public.notifications set resolved_at = now()
   where user_id = v_actor and kind = 'contract_to_sign' and url = '/contratos/' || p_contract_id and resolved_at is null;
end;
$$;
revoke execute on function public.sign_cosigner(uuid, text, text) from public, anon;
grant execute on function public.sign_cosigner(uuid, text, text) to authenticated;

-- Quién es cada inquilino adicional (nombre visible) y quién se puede añadir.
create function public.cosigner_candidates(p_contract_id uuid)
returns table (interest_id uuid, user_id uuid, display_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select i.id, p.id, p.display_name
    from public.contracts c
    join public.interests i on i.listing_id = c.listing_id and i.status = 'accepted' and i.from_user <> c.tenant_id
    join public.profiles p on p.id = i.from_user
   where c.id = p_contract_id and c.landlord_id = (select auth.uid()) and c.status = 'draft' and c.kind::text like 'flat%'
     and not exists (select 1 from public.contract_cosigners k where k.contract_id = c.id and k.user_id = i.from_user);
$$;
revoke execute on function public.cosigner_candidates(uuid) from public, anon;
grant execute on function public.cosigner_candidates(uuid) to authenticated;

-- El código de firma también vale para los inquilinos adicionales.
create or replace function public.issue_signature_code(
  p_contract_id uuid, p_user_id uuid, p_code text, p_ip_hash text default null, p_ua_hash text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_contract public.contracts%rowtype;
  v_email text;
begin
  select * into v_contract from public.contracts where id = p_contract_id;
  if v_contract.id is null or (p_user_id not in (v_contract.landlord_id, v_contract.tenant_id)
     and not exists (select 1 from public.contract_cosigners k where k.contract_id = p_contract_id and k.user_id = p_user_id)) then
    raise exception 'Contrato no encontrado' using errcode = 'no_data_found';
  end if;
  if v_contract.status <> 'sent' then
    raise exception 'Este contrato no está pendiente de firma' using errcode = 'check_violation';
  end if;
  if p_code !~ '^[0-9]{6}$' then
    raise exception 'Código no válido' using errcode = 'check_violation';
  end if;
  if (select count(*) from public.signature_codes
       where contract_id = p_contract_id and user_id = p_user_id and sent_at > now() - interval '1 hour') >= 5 then
    raise exception 'Has pedido demasiados códigos. Espera una hora.' using errcode = 'check_violation';
  end if;
  select email into v_email from auth.users where id = p_user_id;
  if v_email is null then
    raise exception 'Esta cuenta no tiene email' using errcode = 'check_violation';
  end if;
  insert into public.signature_codes (contract_id, user_id, document_hash, code_hash, email, ip_hash, ua_hash)
  values (p_contract_id, p_user_id, v_contract.document_hash,
          private.signature_code_hash(p_contract_id, p_user_id, p_code), v_email, p_ip_hash, p_ua_hash);
  return v_email;
end;
$$;

-- Al borrar la cuenta, sale de los borradores (los contratos firmados se conservan).
create function private.cosigners_forget_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.contract_cosigners k using public.contracts c
   where k.user_id = new.id and c.id = k.contract_id and c.status = 'draft';
  return new;
end;
$$;
create trigger cosigners_forget_account after update of deleted_at on public.profiles
  for each row when (old.deleted_at is null and new.deleted_at is not null)
  execute function private.cosigners_forget_account();
