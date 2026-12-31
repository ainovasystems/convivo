-- =============================================================================
-- Firma con código de un solo uso y constancia de la firma.
--
-- Con el interruptor `require_code` encendido, nadie firma un contrato sin haber
-- recibido en su email un código y haberlo escrito. Lo impone un trigger sobre
-- `contracts`, así que no depende de la web. Nace APAGADO: se enciende cuando el
-- envío de emails esté comprobado (sin él nadie podría firmar):
--   update private.signature_settings set require_code = true;
--
-- El código solo lo puede emitir el servidor (service_role): se guarda su huella,
-- nunca el código. Al firmar queda la constancia en `signature_evidence`.
-- =============================================================================
create table private.signature_settings (
  id boolean primary key default true check (id),
  require_code boolean not null default false
);
insert into private.signature_settings default values;

create table public.signature_codes (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references public.contracts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  document_hash text not null check (document_hash ~ '^[0-9a-f]{64}$'),
  code_hash text not null check (code_hash ~ '^[0-9a-f]{64}$'),
  email text not null,
  ip_hash text,
  ua_hash text,
  attempts int not null default 0,
  sent_at timestamptz not null default now(),
  verified_at timestamptz
);
create index signature_codes_contract_user_idx on public.signature_codes (contract_id, user_id, sent_at desc);
alter table public.signature_codes enable row level security;
revoke all on public.signature_codes from anon, authenticated;

create table public.signature_evidence (
  contract_id uuid not null references public.contracts (id) on delete cascade,
  role text not null check (role in ('landlord', 'tenant')),
  user_id uuid not null references public.profiles (id),
  signed_at timestamptz not null,
  document_hash text not null,
  email text,
  code_sent_at timestamptz,
  code_verified_at timestamptz,
  ip_hash text,
  ua_hash text,
  primary key (contract_id, role)
);
alter table public.signature_evidence enable row level security;
revoke all on public.signature_evidence from anon, authenticated;
grant select (contract_id, role, user_id, signed_at, document_hash, email, code_sent_at, code_verified_at)
  on public.signature_evidence to authenticated;
create policy signature_evidence_parties on public.signature_evidence
  for select to authenticated
  using (exists (
    select 1 from public.contracts c
     where c.id = contract_id and (select auth.uid()) in (c.landlord_id, c.tenant_id)
  ));

create function public.signature_code_required()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$ select require_code from private.signature_settings; $$;
revoke execute on function public.signature_code_required() from public, anon;
grant execute on function public.signature_code_required() to authenticated;

-- La huella liga el código a la persona y al contrato: no vale para otro.
create function private.signature_code_hash(p_contract uuid, p_user uuid, p_code text)
returns text
language sql
immutable
set search_path = ''
as $$ select encode(sha256(convert_to(p_contract::text || ':' || p_user::text || ':' || p_code, 'UTF8')), 'hex'); $$;

-- Solo el servidor: el usuario no puede elegir su código.
create function public.issue_signature_code(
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
  if v_contract.id is null or p_user_id not in (v_contract.landlord_id, v_contract.tenant_id) then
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
revoke execute on function public.issue_signature_code(uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.issue_signature_code(uuid, uuid, text, text, text) to service_role;

-- Devuelve false (sin error) si el código no vale, para que el intento cuente.
create function public.verify_signature_code(p_contract_id uuid, p_code text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_code public.signature_codes%rowtype;
begin
  -- Solo vale el último código enviado, durante 15 minutos y con 5 intentos.
  select * into v_code from public.signature_codes
   where contract_id = p_contract_id and user_id = v_actor
   order by sent_at desc, id desc limit 1
   for update;
  if v_code.id is null or v_code.sent_at < now() - interval '15 minutes' or v_code.attempts >= 5 then
    return false;
  end if;
  if v_code.code_hash <> private.signature_code_hash(p_contract_id, v_actor, coalesce(p_code, '')) then
    update public.signature_codes set attempts = attempts + 1 where id = v_code.id;
    return false;
  end if;
  update public.signature_codes set verified_at = now() where id = v_code.id;
  return true;
end;
$$;
revoke execute on function public.verify_signature_code(uuid, text) from public, anon;
grant execute on function public.verify_signature_code(uuid, text) to authenticated;

create function private.contracts_record_signature()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_party record;
  v_code public.signature_codes%rowtype;
  v_required boolean;
begin
  if new.status = 'cancelled' and old.status <> 'cancelled' then
    -- Sin contrato no queda motivo para guardar el email ni la conexión.
    delete from public.signature_codes where contract_id = new.id;
    delete from public.signature_evidence where contract_id = new.id;
    return new;
  end if;
  select require_code into v_required from private.signature_settings;
  for v_party in
    select * from (values
      ('landlord', new.landlord_id, old.landlord_signed_at, new.landlord_signed_at),
      ('tenant', new.tenant_id, old.tenant_signed_at, new.tenant_signed_at)
    ) as p (role, user_id, before, after)
    where p.before is null and p.after is not null
  loop
    select * into v_code from public.signature_codes
     where contract_id = new.id and user_id = v_party.user_id and document_hash = new.document_hash
       and verified_at > now() - interval '15 minutes'
     order by verified_at desc limit 1;
    if v_required and v_code.id is null then
      raise exception 'Para firmar, escribe el código que te hemos enviado por email' using errcode = 'check_violation';
    end if;
    insert into public.signature_evidence
      (contract_id, role, user_id, signed_at, document_hash, email, code_sent_at, code_verified_at, ip_hash, ua_hash)
    values (new.id, v_party.role, v_party.user_id, v_party.after, new.document_hash,
            v_code.email, v_code.sent_at, v_code.verified_at, v_code.ip_hash, v_code.ua_hash);
  end loop;
  return new;
end;
$$;
create trigger contracts_record_signature
  before update on public.contracts
  for each row execute function private.contracts_record_signature();

-- Sello de tiempo (RFC 3161) de un contrato firmado, si hay un proveedor
-- configurado en el servidor. Se guarda la respuesta del proveedor tal cual.
create table public.contract_timestamps (
  contract_id uuid primary key references public.contracts (id) on delete cascade,
  tsa_url text not null check (char_length(tsa_url) <= 300),
  stamped_hash text not null check (stamped_hash ~ '^[0-9a-f]{64}$'),
  token text not null check (char_length(token) <= 40000),
  created_at timestamptz not null default now()
);
alter table public.contract_timestamps enable row level security;
revoke all on public.contract_timestamps from anon, authenticated;
grant select on public.contract_timestamps to authenticated;
grant select, insert on public.contract_timestamps to service_role;
create policy contract_timestamps_parties on public.contract_timestamps
  for select to authenticated
  using (exists (
    select 1 from public.contracts c
     where c.id = contract_id and (select auth.uid()) in (c.landlord_id, c.tenant_id)
  ));
