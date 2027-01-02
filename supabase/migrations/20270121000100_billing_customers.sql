-- =============================================================================
-- Restos del cobro antes de cobrar de verdad:
--   1. Un solo cliente de pago por persona (también si deja el pago a medias).
--   2. La tarjeta de una cuenta borrada se elimina cuando ya no queda nada por cobrar.
--   3. La tarifa no se esquiva declarando una provincia distinta de la de la dirección.
-- =============================================================================

-- Solo la lee y escribe el servidor.
create table public.billing_customers (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  customer_ref text not null,
  created_at timestamptz not null default now()
);
alter table public.billing_customers enable row level security;
revoke all on public.billing_customers from anon, authenticated;
grant select, insert, update, delete on public.billing_customers to service_role;

insert into public.billing_customers (user_id, customer_ref)
select user_id, customer_ref from public.billing_cards where customer_ref <> 'simulado';

-- «En revisión» también puede acabar en cargo: su tarjeta se conserva hasta resolverlo.
create or replace function private.billing_forget_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.billing_plans where user_id = new.id;
  delete from public.billing_cards b where b.user_id = new.id and not exists (
    select 1 from public.contract_fees f join public.contracts c on c.id = f.contract_id
     where f.landlord_id = new.id and f.status in ('pending', 'review') and c.status = 'signed'
  );
  return new;
end;
$$;

-- Cuentas borradas cuyos datos de pago ya se pueden eliminar (también en el proveedor).
-- Un cargo fallido de una cuenta borrada no se puede reintentar, así que no retiene la tarjeta.
create function public.billing_forget_due()
returns table (user_id uuid, customer_ref text)
language sql
security definer
set search_path = ''
as $$
  select p.id, coalesce(u.customer_ref, b.customer_ref)
    from public.profiles p
    left join public.billing_customers u on u.user_id = p.id
    left join public.billing_cards b on b.user_id = p.id
   where p.deleted_at is not null
     and (u.user_id is not null or b.user_id is not null)
     and not exists (
       select 1 from public.contract_fees f join public.contracts c on c.id = f.contract_id
        where f.landlord_id = p.id and f.status in ('pending', 'review') and c.status = 'signed'
     );
$$;
revoke execute on function public.billing_forget_due() from public, anon, authenticated;
grant execute on function public.billing_forget_due() to service_role;

-- Los dos primeros dígitos del código postal son la provincia (orden del INE).
create function private.community_of_postal_code(p_code text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when p_code ~ '^[0-9]{5}$' then (array[
    'ES-PV','ES-CM','ES-VC','ES-AN','ES-CL','ES-EX','ES-IB','ES-CT','ES-CL','ES-EX',
    'ES-AN','ES-VC','ES-CM','ES-AN','ES-GA','ES-CM','ES-CT','ES-AN','ES-CM','ES-PV',
    'ES-AN','ES-AR','ES-AN','ES-CL','ES-CT','ES-RI','ES-GA','ES-MD','ES-AN','ES-MC',
    'ES-NC','ES-GA','ES-AS','ES-CL','ES-CN','ES-GA','ES-CL','ES-CN','ES-CB','ES-CL',
    'ES-AN','ES-CL','ES-CT','ES-AR','ES-CM','ES-VC','ES-CL','ES-PV','ES-CL','ES-AR',
    'ES-CE','ES-ML'
  ])[left(p_code, 2)::int] end;
$$;

-- Se cobra si cobra la comunidad declarada o la del código postal (el del contrato o el de
-- la dirección del anuncio).
create or replace function private.fee_decision(p_contract public.contracts, out amount int, out status text, out community text, out dwelling text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_listing public.listings%rowtype;
  v_prices public.billing_prices%rowtype;
  v_charging text;
begin
  select * into v_listing from public.listings where id = p_contract.listing_id;
  select * into v_prices from public.billing_prices;
  amount := case when v_listing.kind = 'flat' then v_prices.flat_cents else v_prices.room_cents end;
  community := private.community_of(v_listing.province);
  select r.code into v_charging
    from (values
      (1, community),
      (2, private.community_of_postal_code((
        select m.code[1] from regexp_matches(p_contract.terms ->> 'address', '\m([0-9]{5})\M', 'g')
          with ordinality as m(code, n) order by m.n desc limit 1))),
      (3, private.community_of_postal_code((
        select a.postal_code from public.listing_addresses a where a.listing_id = p_contract.listing_id)))
    ) as c(priority, code)
    join public.billing_regions r on r.code = c.code and r.charging_active
   order by c.priority
   limit 1;
  community := coalesce(v_charging, community);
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
  elsif v_charging is null then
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
