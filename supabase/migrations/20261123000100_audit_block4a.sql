-- Arreglos de la auditoría 4A (pantallas y textos).
--
--  Menor 22  El aviso «Se ha cancelado un contrato» no decía cuál ni quién lo
--            canceló. Ahora lleva el título del anuncio, quién lo canceló y la
--            fecha (hora de España). Mismas reglas que antes: solo cambia el texto.
--  Archivar  En «Mis anuncios», quien publicó un anuncio CERRADO puede archivarlo
--            para quitarlo de la lista. El anuncio sigue existiendo tal cual (un
--            cerrado es inmutable: por eso es una tabla aparte y no una columna),
--            y los contratos, estancias y reseñas no se tocan.
--
-- Se escribe para que el código anterior siga funcionando (decisión 79): solo
-- redefine una función con la misma firma y añade una tabla.

-- -----------------------------------------------------------------------------
-- 1. cancel_contract: aviso que dice cuál, quién y cuándo
-- -----------------------------------------------------------------------------
create or replace function public.cancel_contract(p_contract_id uuid)
returns public.contracts
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_contract public.contracts%rowtype;
  v_title text;
  v_actor_name text;
begin
  select * into v_contract from public.contracts where id = p_contract_id for update;
  if v_contract.id is null or v_actor is null or v_actor not in (v_contract.landlord_id, v_contract.tenant_id) then
    raise exception 'Contrato no encontrado' using errcode = 'no_data_found';
  end if;
  if v_contract.status not in ('draft', 'sent') then
    raise exception 'Un contrato firmado o cancelado no se puede cancelar' using errcode = 'check_violation';
  end if;
  perform set_config('convivo.contract_rpc', 'on', true);
  update public.contracts
     set status = 'cancelled', cancelled_at = now(), cancelled_by = v_actor
   where id = p_contract_id
  returning * into v_contract;
  if v_contract.sent_at is not null then
    select left(l.title, 120) into v_title from public.listings l where l.id = v_contract.listing_id;
    select p.display_name into v_actor_name from public.profiles p where p.id = v_actor;
    insert into public.notifications (user_id, kind, title, body, url)
    values (case when v_actor = v_contract.landlord_id then v_contract.tenant_id else v_contract.landlord_id end,
            'contract_cancelled',
            case when coalesce(v_title, '') <> '' then 'Se ha cancelado el contrato de «' || v_title || '»'
                 else 'Se ha cancelado un contrato pendiente de firma' end,
            coalesce(nullif(v_actor_name, ''), 'La otra parte') || ' canceló el contrato el '
              || to_char(now() at time zone 'Europe/Madrid', 'DD/MM/YYYY') || ', antes de que firmarais los dos.',
            '/contratos/' || v_contract.id);
  end if;
  return v_contract;
end;
$$;

revoke execute on function public.cancel_contract(uuid) from public, anon;
grant execute on function public.cancel_contract(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 2. Anuncios cerrados archivados (solo los quita de «Mis anuncios»)
-- -----------------------------------------------------------------------------
create table public.listing_archives (
  listing_id uuid primary key references public.listings (id) on delete cascade,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  archived_at timestamptz not null default now()
);

comment on table public.listing_archives is
  'Anuncios cerrados que su dueño ha archivado: no salen en «Mis anuncios». El anuncio no cambia.';

create index listing_archives_owner_idx on public.listing_archives (owner_id);

alter table public.listing_archives enable row level security;
revoke all on public.listing_archives from anon, authenticated;
grant select, insert, delete on public.listing_archives to authenticated;

create policy listing_archives_select_own on public.listing_archives
  for select to authenticated
  using (owner_id = (select auth.uid()));

-- Solo el dueño y solo de un anuncio suyo que ya esté cerrado.
create policy listing_archives_insert_own_closed on public.listing_archives
  for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and exists (
      select 1 from public.listings l
       where l.id = listing_id and l.owner_id = (select auth.uid()) and l.status = 'closed'
    )
  );

-- Devolverlo a la lista.
create policy listing_archives_delete_own on public.listing_archives
  for delete to authenticated
  using (owner_id = (select auth.uid()));
