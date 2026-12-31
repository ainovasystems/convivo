-- =============================================================================
-- Desistimiento de la parte arrendadora (TRLGDCU arts. 98, 102, 103 y 108), sin
-- cambiar precios ni el momento del cargo. BORRADOR pendiente del abogado.
--   - Tarifa por contrato: antes de enviar, pide que el servicio empiece ya y
--     acepta que, firmado el contrato, pierde el derecho. Antes de la firma puede
--     desistir cancelándolo, sin coste.
--   - Plan Casero: 14 días para desistir; se devuelve el precio menos la parte
--     ya prestada (la mayor entre el tiempo usado y los contratos ya firmados).
-- Con el cobro apagado no cambia nada: el código anterior sigue funcionando.
-- =============================================================================
create table public.billing_consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id),
  kind text not null check (kind in ('contract', 'plan')),
  contract_id uuid references public.contracts (id) on delete set null,
  listing_id uuid references public.listings (id) on delete set null,
  amount_cents int not null check (amount_cents >= 0),
  text_version text not null check (char_length(text_version) between 1 and 40),
  accepted_at timestamptz not null default now()
);
create index billing_consents_contract_idx on public.billing_consents (contract_id);
alter table public.billing_consents enable row level security;
revoke all on public.billing_consents from anon, authenticated;
grant select on public.billing_consents to authenticated;
grant select, insert on public.billing_consents to service_role;
create policy billing_consents_own on public.billing_consents
  for select to authenticated using (user_id = (select auth.uid()));

create function public.record_contract_consent(p_contract_id uuid, p_version text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_contract public.contracts%rowtype;
begin
  select * into v_contract from public.contracts c where c.id = p_contract_id;
  if v_contract.id is null or v_contract.landlord_id is distinct from (select auth.uid()) or v_contract.status <> 'draft' then
    raise exception 'Contrato no encontrado' using errcode = 'no_data_found';
  end if;
  insert into public.billing_consents (user_id, kind, contract_id, listing_id, amount_cents, text_version)
  select v_contract.landlord_id, 'contract', v_contract.id, v_contract.listing_id, d.amount, p_version
    from private.fee_decision(v_contract) d;
end;
$$;
revoke execute on function public.record_contract_consent(uuid, text) from public, anon;
grant execute on function public.record_contract_consent(uuid, text) to authenticated;

create function private.contracts_require_consent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fee record;
begin
  select * into v_fee from private.fee_decision(new);
  if v_fee.status in ('pending', 'review')
     and coalesce((select r.charging_active from public.billing_regions r where r.code = v_fee.community), false)
     and not exists (select 1 from public.billing_consents k where k.contract_id = new.id and k.user_id = new.landlord_id) then
    raise exception 'Antes de enviarlo, marca la casilla de la tarifa de Hommie' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger contracts_require_consent
  before update of status on public.contracts
  for each row when (old.status = 'draft' and new.status = 'sent')
  execute function private.contracts_require_consent();

alter table public.billing_plans
  add column paid_cents int,
  add column withdrawn_at timestamptz,
  add column refund_cents int check (refund_cents >= 0),
  add column refunded_at timestamptz;
grant select (paid_cents, withdrawn_at, refund_cents, refunded_at) on public.billing_plans to authenticated;

create function private.billing_plans_price()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.paid_cents is null then
    select plan_cents into new.paid_cents from public.billing_prices;
  end if;
  return new;
end;
$$;
create trigger billing_plans_price before insert on public.billing_plans
  for each row execute function private.billing_plans_price();

create function public.withdraw_plan(p_plan_id uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan public.billing_plans%rowtype;
  v_paid int;
  v_time int;
  v_used int;
  v_refund int;
begin
  select * into v_plan from public.billing_plans p where p.id = p_plan_id for update;
  if v_plan.id is null or v_plan.user_id is distinct from (select auth.uid()) then
    raise exception 'Plan no encontrado' using errcode = 'no_data_found';
  end if;
  if v_plan.withdrawn_at is not null then
    return v_plan.refund_cents;
  end if;
  if now() > v_plan.starts_at + interval '14 days' then
    raise exception 'El plazo de 14 días para desistir ya ha pasado' using errcode = 'check_violation';
  end if;
  v_paid := coalesce(v_plan.paid_cents, (select plan_cents from public.billing_prices));
  v_time := ceil(v_paid * floor(extract(epoch from now() - v_plan.starts_at) / 86400) / 365.0);
  select coalesce(sum(f.amount_cents), 0) into v_used
    from public.contract_fees f join public.contracts c on c.id = f.contract_id
   where f.landlord_id = v_plan.user_id and f.status = 'plan' and f.dwelling_key = v_plan.dwelling_key
     and f.created_at >= v_plan.starts_at and c.status = 'signed';
  v_refund := greatest(v_paid - greatest(v_time, v_used), 0);
  update public.billing_plans
     set withdrawn_at = now(), ends_at = now(), refund_cents = v_refund
   where id = v_plan.id;
  -- Los contratos enviados y aún sin firmar dejan de estar cubiertos.
  update public.contract_fees f set status = 'pending'
    from public.contracts c
   where c.id = f.contract_id and c.status = 'sent'
     and f.landlord_id = v_plan.user_id and f.status = 'plan' and f.dwelling_key = v_plan.dwelling_key
     and f.created_at >= v_plan.starts_at;
  return v_refund;
end;
$$;
revoke execute on function public.withdraw_plan(uuid) from public, anon;
grant execute on function public.withdraw_plan(uuid) to authenticated;

create function public.plan_refunds_due()
returns table (plan_id uuid, refund_cents int, payment_ref text)
language sql
security definer
set search_path = ''
as $$
  select p.id, p.refund_cents, p.payment_ref from public.billing_plans p
   where p.withdrawn_at is not null and p.refunded_at is null;
$$;
revoke execute on function public.plan_refunds_due() from public, anon, authenticated;
grant execute on function public.plan_refunds_due() to service_role;

create function public.record_plan_refund(p_plan_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.billing_plans set refunded_at = now()
   where id = p_plan_id and withdrawn_at is not null and refunded_at is null;
$$;
revoke execute on function public.record_plan_refund(uuid) from public, anon, authenticated;
grant execute on function public.record_plan_refund(uuid) to service_role;
