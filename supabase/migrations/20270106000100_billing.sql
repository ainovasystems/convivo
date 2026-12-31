-- =============================================================================
-- Cobro a la parte arrendadora (modelo aprobado, diciembre de 2026).
--
--   - Quien busca casa no paga nunca.
--   - 49 € por contrato de habitación y 99 € de piso (IVA incluido), con la
--     tarjeta guardada ANTES de enviar y el cargo el día de entrada.
--   - Plan Casero 129 €/año: una vivienda, contratos sin límite.
--   - Quien realquila no paga, con una sola vivienda por cuenta; más, a revisión.
--   - El cobro se activa por comunidad autónoma y nace APAGADO en todas: hasta
--     entonces es un piloto gratis que enseña el precio.
--
-- El dinero lo mueve el proveedor de pagos; aquí solo constan importes, estados
-- y referencias. Todo lo escribe el servidor (service_role) o estas funciones.
-- =============================================================================

create table public.billing_prices (
  id boolean primary key default true check (id),
  room_cents int not null default 4900 check (room_cents >= 0),
  flat_cents int not null default 9900 check (flat_cents >= 0),
  plan_cents int not null default 12900 check (plan_cents >= 0)
);
insert into public.billing_prices default values;

create table public.billing_regions (
  code text primary key check (code ~ '^ES-[A-Z]{2}$'),
  name text not null,
  charging_active boolean not null default false
);
insert into public.billing_regions (code, name) values
  ('ES-AN', 'Andalucía'), ('ES-AR', 'Aragón'), ('ES-AS', 'Asturias'), ('ES-IB', 'Illes Balears'),
  ('ES-CN', 'Canarias'), ('ES-CB', 'Cantabria'), ('ES-CL', 'Castilla y León'), ('ES-CM', 'Castilla-La Mancha'),
  ('ES-CT', 'Cataluña'), ('ES-VC', 'Comunitat Valenciana'), ('ES-EX', 'Extremadura'), ('ES-GA', 'Galicia'),
  ('ES-RI', 'La Rioja'), ('ES-MD', 'Comunidad de Madrid'), ('ES-MC', 'Región de Murcia'), ('ES-NC', 'Navarra'),
  ('ES-PV', 'País Vasco'), ('ES-CE', 'Ceuta'), ('ES-ML', 'Melilla');

alter table public.billing_prices enable row level security;
alter table public.billing_regions enable row level security;
revoke all on public.billing_prices, public.billing_regions from anon, authenticated;
grant select on public.billing_prices, public.billing_regions to anon, authenticated;
create policy billing_prices_read on public.billing_prices for select to anon, authenticated using (true);
create policy billing_regions_read on public.billing_regions for select to anon, authenticated using (true);

-- Provincia (como en listings) → comunidad autónoma. El espejo está en src/lib/regions.
create function private.community_of(p_province text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_province in ('Almería','Cádiz','Córdoba','Granada','Huelva','Jaén','Málaga','Sevilla') then 'ES-AN'
    when p_province in ('Huesca','Teruel','Zaragoza') then 'ES-AR'
    when p_province = 'Asturias' then 'ES-AS'
    when p_province = 'Illes Balears' then 'ES-IB'
    when p_province in ('Las Palmas','Santa Cruz de Tenerife') then 'ES-CN'
    when p_province = 'Cantabria' then 'ES-CB'
    when p_province in ('Ávila','Burgos','León','Palencia','Salamanca','Segovia','Soria','Valladolid','Zamora') then 'ES-CL'
    when p_province in ('Albacete','Ciudad Real','Cuenca','Guadalajara','Toledo') then 'ES-CM'
    when p_province in ('Barcelona','Girona','Lleida','Tarragona') then 'ES-CT'
    when p_province in ('Alicante','Castellón','Valencia') then 'ES-VC'
    when p_province in ('Badajoz','Cáceres') then 'ES-EX'
    when p_province in ('A Coruña','Lugo','Ourense','Pontevedra') then 'ES-GA'
    when p_province = 'La Rioja' then 'ES-RI'
    when p_province = 'Madrid' then 'ES-MD'
    when p_province = 'Murcia' then 'ES-MC'
    when p_province = 'Navarra' then 'ES-NC'
    when p_province in ('Álava','Bizkaia','Gipuzkoa') then 'ES-PV'
    when p_province = 'Ceuta' then 'ES-CE'
    when p_province = 'Melilla' then 'ES-ML'
  end;
$$;

-- La provincia decide la comunidad y, con ella, si se cobra: lista cerrada para que
-- nadie se salte la tarifa escribiendo por la API una provincia inventada.
alter table public.listings add constraint listings_province_known check (province in (
  'A Coruña', 'Álava', 'Albacete', 'Alicante', 'Almería', 'Asturias', 'Ávila', 'Badajoz', 'Barcelona', 'Bizkaia', 'Burgos', 'Cáceres', 'Cádiz', 'Cantabria', 'Castellón', 'Ceuta', 'Ciudad Real', 'Córdoba', 'Cuenca', 'Gipuzkoa', 'Girona', 'Granada', 'Guadalajara', 'Huelva', 'Huesca', 'Illes Balears', 'Jaén', 'La Rioja', 'Las Palmas', 'León', 'Lleida', 'Lugo', 'Madrid', 'Málaga', 'Melilla', 'Murcia', 'Navarra', 'Ourense', 'Palencia', 'Pontevedra', 'Salamanca', 'Santa Cruz de Tenerife', 'Segovia', 'Sevilla', 'Soria', 'Tarragona', 'Teruel', 'Toledo', 'Valencia', 'Valladolid', 'Zamora', 'Zaragoza'
)) not valid;

-- La vivienda es la dirección exacta: las habitaciones de un mismo piso coinciden.
create function private.normalize_address(p_address text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(lower(regexp_replace(coalesce(p_address, ''), '[^[:alnum:]]', '', 'g')), '');
$$;

create function private.dwelling_key(p_listing uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  -- Mismo orden en que se escribe la dirección en el contrato: calle, piso, código postal y ciudad.
  select coalesce(
    (select private.normalize_address(concat_ws(' ', a.address_line, a.floor_door, a.postal_code, l.city))
       from public.listing_addresses a join public.listings l on l.id = a.listing_id
      where a.listing_id = p_listing),
    p_listing::text);
$$;

create table public.billing_cards (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  customer_ref text not null,
  payment_method_ref text not null,
  brand text,
  last4 text check (last4 ~ '^[0-9]{4}$'),
  saved_at timestamptz not null default now()
);

create table public.billing_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  listing_id uuid references public.listings (id) on delete set null,
  dwelling_key text not null,
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  payment_ref text unique
);
create index billing_plans_user_idx on public.billing_plans (user_id);

create table public.contract_fees (
  contract_id uuid primary key references public.contracts (id) on delete cascade,
  landlord_id uuid not null references public.profiles (id),
  amount_cents int not null check (amount_cents >= 0),
  status text not null check (status in (
    'pilot', 'plan', 'sublet', 'review', 'pending', 'paid', 'failed', 'waived', 'void', 'refund_due', 'refunded'
  )),
  community text,
  dwelling_key text,
  charge_on date,
  would_pay boolean,
  attempts int not null default 0,
  payment_ref text,
  charged_at timestamptz,
  no_entry_reported_at timestamptz,
  no_entry_confirmed_at timestamptz,
  created_at timestamptz not null default now()
);
create index contract_fees_landlord_idx on public.contract_fees (landlord_id);

alter table public.billing_cards enable row level security;
alter table public.billing_plans enable row level security;
alter table public.contract_fees enable row level security;
revoke all on public.billing_cards, public.billing_plans, public.contract_fees from anon, authenticated;
grant select (user_id, brand, last4, saved_at) on public.billing_cards to authenticated;
grant select (id, user_id, listing_id, starts_at, ends_at) on public.billing_plans to authenticated;
grant select (contract_id, landlord_id, amount_cents, status, charge_on, would_pay, charged_at, no_entry_reported_at, no_entry_confirmed_at, created_at)
  on public.contract_fees to authenticated;
grant select, insert, update, delete on public.billing_cards, public.billing_plans, public.contract_fees to service_role;
grant select, update on public.billing_regions, public.billing_prices to service_role;
create policy billing_cards_own on public.billing_cards for select to authenticated using (user_id = (select auth.uid()));
create policy billing_plans_own on public.billing_plans for select to authenticated using (user_id = (select auth.uid()));
-- La tarifa es asunto de la parte arrendadora; la arrendataria solo la ve para confirmar que no entró.
create policy contract_fees_parties on public.contract_fees
  for select to authenticated
  using (
    landlord_id = (select auth.uid())
    or (no_entry_reported_at is not null and exists (
      select 1 from public.contracts c where c.id = contract_id and c.tenant_id = (select auth.uid())
    ))
  );

-- Qué se cobraría por un contrato hoy: importe y estado.
create function private.fee_decision(p_contract public.contracts, out amount int, out status text, out community text, out dwelling text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_listing public.listings%rowtype;
  v_prices public.billing_prices%rowtype;
begin
  select * into v_listing from public.listings where id = p_contract.listing_id;
  select * into v_prices from public.billing_prices;
  amount := case when v_listing.kind = 'flat' then v_prices.flat_cents else v_prices.room_cents end;
  community := private.community_of(v_listing.province);
  -- Manda la dirección escrita en el contrato (la que firman las dos partes): cambiar
  -- la del anuncio no traslada el Plan Casero a otra vivienda.
  dwelling := coalesce(private.normalize_address(p_contract.terms ->> 'address'), private.dwelling_key(p_contract.listing_id));
  if v_listing.publisher_role = 'tenant' then
    amount := 0;
    status := case when exists (
      select 1 from public.contract_fees f
       where f.landlord_id = p_contract.landlord_id and f.status = 'sublet' and f.dwelling_key is distinct from dwelling
    ) then 'review' else 'sublet' end;
    if status = 'review' then
      amount := case when v_listing.kind = 'flat' then v_prices.flat_cents else v_prices.room_cents end;
    end if;
  elsif not coalesce((select r.charging_active from public.billing_regions r where r.code = community), false) then
    status := 'pilot';
  elsif exists (
    select 1 from public.billing_plans p
     where p.user_id = p_contract.landlord_id and p.dwelling_key = dwelling and now() between p.starts_at and p.ends_at
  ) then
    status := 'plan';
  else
    status := 'pending';
  end if;
end;
$$;

-- Lo que verá quien arrienda antes de enviar.
create function public.contract_fee_preview(p_contract_id uuid)
returns table (amount_cents int, status text, has_card boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_contract public.contracts%rowtype;
begin
  select * into v_contract from public.contracts c where c.id = p_contract_id;
  if v_contract.id is null or v_contract.landlord_id is distinct from (select auth.uid()) then
    return;
  end if;
  return query
    select d.amount, d.status, exists (select 1 from public.billing_cards b where b.user_id = v_contract.landlord_id)
      from private.fee_decision(v_contract) d;
end;
$$;
revoke execute on function public.contract_fee_preview(uuid) from public, anon;
grant execute on function public.contract_fee_preview(uuid) to authenticated;

create function private.contracts_billing()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fee record;
begin
  if old.status = 'draft' and new.status = 'sent' then
    select * into v_fee from private.fee_decision(new);
    if v_fee.status in ('pending', 'review')
       and coalesce((select r.charging_active from public.billing_regions r where r.code = v_fee.community), false)
       and not exists (select 1 from public.billing_cards b where b.user_id = new.landlord_id) then
      raise exception 'Guarda una tarjeta antes de enviar el contrato (no se cobra nada hasta el día de entrada)' using errcode = 'check_violation';
    end if;
    insert into public.contract_fees (contract_id, landlord_id, amount_cents, status, community, dwelling_key, charge_on)
    values (new.id, new.landlord_id, v_fee.amount, v_fee.status, v_fee.community, v_fee.dwelling,
            nullif(new.terms ->> 'start_date', '')::date);
  elsif new.status = 'cancelled' and old.status <> 'cancelled' then
    update public.contract_fees set status = 'void' where contract_id = new.id and status not in ('paid', 'refunded', 'refund_due');
  end if;
  return new;
end;
$$;
create trigger contracts_billing
  after update of status on public.contracts
  for each row execute function private.contracts_billing();

-- Con un cargo devuelto: ni publicar ni preparar contratos hasta pagar.
create function private.billing_block()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
begin
  if tg_table_name = 'listings' then
    if new.status <> 'active' or (tg_op = 'UPDATE' and old.status = 'active') then return new; end if;
    v_user := new.owner_id;
  else
    v_user := new.landlord_id;
  end if;
  if exists (select 1 from public.contract_fees f where f.landlord_id = v_user and f.status = 'failed') then
    raise exception 'Tienes un pago pendiente con Hommie: revísalo en «Mi cuenta» para seguir' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger billing_block before insert or update of status on public.listings
  for each row execute function private.billing_block();
create trigger billing_block before insert on public.contracts
  for each row execute function private.billing_block();
create trigger billing_block_send before update of status on public.contracts
  for each row when (old.status = 'draft' and new.status = 'sent') execute function private.billing_block();

-- Al borrar la cuenta se van la tarjeta y el plan. La tarjeta solo se conserva
-- mientras quede por cobrar un contrato ya firmado.
create function private.billing_forget_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.billing_plans where user_id = new.id;
  delete from public.billing_cards b where b.user_id = new.id and not exists (
    select 1 from public.contract_fees f join public.contracts c on c.id = f.contract_id
     where f.landlord_id = new.id and f.status in ('pending', 'failed') and c.status = 'signed'
  );
  return new;
end;
$$;
create trigger billing_forget_account after update of deleted_at on public.profiles
  for each row when (old.deleted_at is null and new.deleted_at is not null)
  execute function private.billing_forget_account();

-- En el piloto, quien arrienda dice si pagaría ese precio.
create function public.answer_pilot_fee(p_contract_id uuid, p_would_pay boolean)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.contract_fees set would_pay = p_would_pay
   where contract_id = p_contract_id and landlord_id = (select auth.uid()) and status = 'pilot';
$$;
revoke execute on function public.answer_pilot_fee(uuid, boolean) from public, anon;
grant execute on function public.answer_pilot_fee(uuid, boolean) to authenticated;

-- «No llegó a entrar»: lo avisa quien arrienda (7 días) y solo se perdona si lo confirma la otra parte.
create function public.report_no_entry(p_contract_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fee public.contract_fees%rowtype;
  v_contract public.contracts%rowtype;
begin
  select * into v_contract from public.contracts where id = p_contract_id;
  select * into v_fee from public.contract_fees where contract_id = p_contract_id for update;
  if v_fee.contract_id is null or v_fee.landlord_id is distinct from (select auth.uid()) or v_contract.status <> 'signed' then
    raise exception 'Contrato no encontrado' using errcode = 'no_data_found';
  end if;
  if v_fee.status not in ('pending', 'paid', 'failed', 'review') then
    raise exception 'Este contrato no tiene ningún cargo' using errcode = 'check_violation';
  end if;
  if private.today_es() < v_fee.charge_on or private.today_es() > v_fee.charge_on + 7 then
    raise exception 'Se avisa desde el día de entrada y durante 7 días' using errcode = 'check_violation';
  end if;
  if v_fee.no_entry_reported_at is not null then return; end if;
  update public.contract_fees set no_entry_reported_at = now() where contract_id = p_contract_id;
  insert into public.notifications (user_id, kind, title, body, url)
  values (v_contract.tenant_id, 'fee_no_entry_to_confirm', '¿Llegaste a entrar en la vivienda?',
          'La otra parte dice que no llegaste a entrar. Confírmalo solo si es así.', '/contratos/' || p_contract_id);
end;
$$;
revoke execute on function public.report_no_entry(uuid) from public, anon;
grant execute on function public.report_no_entry(uuid) to authenticated;

create function public.answer_no_entry(p_contract_id uuid, p_did_not_enter boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fee public.contract_fees%rowtype;
begin
  select f.* into v_fee from public.contract_fees f
    join public.contracts c on c.id = f.contract_id
   where f.contract_id = p_contract_id and c.tenant_id = (select auth.uid()) and f.no_entry_reported_at is not null
   for update of f;
  if v_fee.contract_id is null then
    raise exception 'No hay nada que confirmar' using errcode = 'no_data_found';
  end if;
  if v_fee.no_entry_confirmed_at is not null then return; end if;
  if p_did_not_enter then
    update public.contract_fees
       set no_entry_confirmed_at = now(),
           status = case when status = 'paid' then 'refund_due' else 'waived' end
     where contract_id = p_contract_id;
  end if;
  update public.notifications set resolved_at = now()
   where user_id = (select auth.uid()) and kind = 'fee_no_entry_to_confirm'
     and url = '/contratos/' || p_contract_id and resolved_at is null;
end;
$$;
revoke execute on function public.answer_no_entry(uuid, boolean) from public, anon;
grant execute on function public.answer_no_entry(uuid, boolean) to authenticated;

-- Cargos que tocan hoy y devoluciones pendientes (tarea diaria).
create function public.fees_due()
returns table (contract_id uuid, landlord_id uuid, amount_cents int, status text, attempts int, payment_ref text,
               customer_ref text, payment_method_ref text)
language sql
security definer
set search_path = ''
as $$
  select f.contract_id, f.landlord_id, f.amount_cents, f.status, f.attempts, f.payment_ref, b.customer_ref, b.payment_method_ref
    from public.contract_fees f
    join public.contracts c on c.id = f.contract_id
    left join public.billing_cards b on b.user_id = f.landlord_id
   where (f.status = 'pending' and c.status = 'signed' and f.charge_on <= private.today_es())
      or f.status = 'refund_due';
$$;
revoke execute on function public.fees_due() from public, anon, authenticated;
grant execute on function public.fees_due() to service_role;

create function public.record_fee_result(p_contract_id uuid, p_outcome text, p_payment_ref text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fee public.contract_fees%rowtype;
begin
  select * into v_fee from public.contract_fees where contract_id = p_contract_id for update;
  if p_outcome = 'paid' and v_fee.status in ('pending', 'failed') then
    update public.contract_fees set status = 'paid', charged_at = now(), payment_ref = p_payment_ref, attempts = attempts + 1
     where contract_id = p_contract_id;
    update public.notifications set resolved_at = now()
     where user_id = v_fee.landlord_id and kind = 'fee_failed' and resolved_at is null;
  elsif p_outcome = 'failed' and v_fee.status in ('pending', 'failed') then
    update public.contract_fees set status = 'failed', attempts = attempts + 1 where contract_id = p_contract_id;
    insert into public.notifications (user_id, kind, title, body, url)
    values (v_fee.landlord_id, 'fee_failed', 'No hemos podido cobrar la tarifa de Hommie',
            'Revisa tu tarjeta. Hasta entonces no puedes publicar ni preparar contratos.', '/cuenta?pagos=1');
  elsif p_outcome = 'refunded' and v_fee.status = 'refund_due' then
    update public.contract_fees set status = 'refunded' where contract_id = p_contract_id;
  end if;
end;
$$;
revoke execute on function public.record_fee_result(uuid, text, text) from public, anon, authenticated;
grant execute on function public.record_fee_result(uuid, text, text) to service_role;

-- Guardar la tarjeta vuelve a intentar los cargos fallidos.
create function private.billing_card_saved()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.contract_fees set status = 'pending' where landlord_id = new.user_id and status = 'failed';
  update public.notifications set resolved_at = now() where user_id = new.user_id and kind = 'fee_failed' and resolved_at is null;
  return new;
end;
$$;
create trigger billing_card_saved after insert or update on public.billing_cards
  for each row execute function private.billing_card_saved();

create function public.admin_set_charging(p_code text, p_active boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Solo administradores' using errcode = 'insufficient_privilege';
  end if;
  update public.billing_regions set charging_active = p_active where code = p_code;
  insert into public.moderation_log (actor_id, action, target_type, target_id, note)
  values ((select auth.uid()), 'charging_changed', 'billing', (select auth.uid()),
          p_code || case when p_active then ': cobro encendido' else ': cobro apagado' end);
end;
$$;
revoke execute on function public.admin_set_charging(text, boolean) from public, anon;
grant execute on function public.admin_set_charging(text, boolean) to authenticated;

create function public.admin_resolve_fee(p_contract_id uuid, p_charge boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Solo administradores' using errcode = 'insufficient_privilege';
  end if;
  update public.contract_fees
     set status = case
       when p_charge and status = 'review' then 'pending'
       when not p_charge and status in ('review', 'pending', 'failed') then 'waived'
       when not p_charge and status = 'paid' then 'refund_due'
       else status end
   where contract_id = p_contract_id;
  insert into public.moderation_log (actor_id, action, target_type, target_id, note)
  values ((select auth.uid()), 'fee_resolved', 'billing', p_contract_id, case when p_charge then 'Cobrar' else 'No cobrar' end);
end;
$$;
revoke execute on function public.admin_resolve_fee(uuid, boolean) from public, anon;
grant execute on function public.admin_resolve_fee(uuid, boolean) to authenticated;

alter table public.moderation_log drop constraint moderation_log_action;
alter table public.moderation_log
  add constraint moderation_log_action check (action in (
    'report_dismissed', 'report_resolved', 'review_deleted', 'listing_flag_dismissed', 'listing_flag_actioned',
    'notice_actioned', 'notice_rejected', 'listing_closed', 'account_suspended', 'account_restored',
    'charging_changed', 'fee_resolved'
  ));
alter table public.moderation_log drop constraint moderation_log_target_type;
alter table public.moderation_log
  add constraint moderation_log_target_type check (target_type in ('report', 'review', 'listing_flag', 'notice', 'listing', 'account', 'billing'));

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
    'stay_to_close', 'review_hidden', 'review_restored', 'listing_hidden',
    'account_suspended', 'account_restored', 'counterpart_suspended', 'listing_paused',
    'fee_failed', 'fee_no_entry_to_confirm'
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
    'stay_to_close', 'listing_hidden',
    'fee_failed', 'fee_no_entry_to_confirm'
  );
$$;

-- Plan Casero pagado: un año para la vivienda de ese anuncio. Idempotente por referencia de pago.
create function public.activate_plan(p_user_id uuid, p_listing_id uuid, p_payment_ref text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.billing_plans (user_id, listing_id, dwelling_key, ends_at, payment_ref)
  select p_user_id, l.id, private.dwelling_key(l.id), now() + interval '1 year', p_payment_ref
    from public.listings l where l.id = p_listing_id and l.owner_id = p_user_id
  on conflict (payment_ref) do nothing;
$$;
revoke execute on function public.activate_plan(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.activate_plan(uuid, uuid, text) to service_role;

create function public.admin_fees_in_review()
returns table (contract_id uuid, landlord_name text, amount_cents int)
language sql
stable
security definer
set search_path = ''
as $$
  select f.contract_id, p.display_name, f.amount_cents
    from public.contract_fees f join public.profiles p on p.id = f.landlord_id
   where f.status = 'review' and private.is_admin();
$$;
revoke execute on function public.admin_fees_in_review() from public, anon;
grant execute on function public.admin_fees_in_review() to authenticated;
