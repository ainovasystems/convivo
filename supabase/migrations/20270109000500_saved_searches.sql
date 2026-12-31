-- =============================================================================
-- Búsquedas guardadas: «avísame cuando salga algo así». Aviso en la app (y en el
-- móvil, por el mecanismo de avisos) y email, con tope diario y baja en un toque.
-- El criterio es el mismo que el de la búsqueda (applyListingFilters).
-- =============================================================================
create function private.valid_search(p jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  k text;
  v text;
begin
  if jsonb_typeof(p) <> 'object' then return false; end if;
  for k, v in select key, value from jsonb_each_text(p) loop
    if k = 'tipo' and v in ('room', 'flat', 'seeking') then continue; end if;
    if k = 'zona' and v ~ '^(es|ES-[A-Z]{2})$' then continue; end if;
    if k in ('provincia', 'ciudad') and char_length(v) between 1 and 80 then continue; end if;
    if k in ('precio_min', 'precio_max') and v ~ '^[0-9]{1,6}$' then continue; end if;
    if k = 'desde' and v ~ '^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$' then continue; end if;
    if k = 'periodo' and v in ('indefinido', 'curso', 'fechas') then continue; end if;
    if k in ('amueblado', 'gastos', 'mascotas', 'fumadores', 'firma') and v = 'true' then continue; end if;
    return false;
  end loop;
  return true;
end;
$$;
revoke execute on function private.valid_search(jsonb) from public;
grant execute on function private.valid_search(jsonb) to authenticated, service_role;

create table public.saved_searches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  filters jsonb not null check (private.valid_search(filters)),
  email boolean not null default true,
  created_at timestamptz not null default now(),
  unique (user_id, filters)
);
create index saved_searches_user_idx on public.saved_searches (user_id);

create table public.saved_search_matches (
  search_id uuid not null references public.saved_searches (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  notified boolean not null default false,
  emailed_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (search_id, listing_id)
);
create index saved_search_matches_listing_idx on public.saved_search_matches (listing_id);
create index saved_search_matches_pending_idx on public.saved_search_matches (user_id) where notified and emailed_at is null;

alter table public.saved_searches enable row level security;
alter table public.saved_search_matches enable row level security;
revoke all on public.saved_searches, public.saved_search_matches from anon, authenticated;
grant select, delete on public.saved_searches to authenticated;
grant insert (user_id, filters, email) on public.saved_searches to authenticated;
grant update (email) on public.saved_searches to authenticated;
grant select, delete on public.saved_searches to service_role;
grant select, update on public.saved_search_matches to service_role;
create policy saved_searches_own on public.saved_searches
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create function private.saved_searches_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.saved_searches s where s.user_id = new.user_id) >= 10 then
    raise exception 'Puedes guardar hasta 10 búsquedas. Borra alguna para añadir otra' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger saved_searches_limit before insert on public.saved_searches
  for each row execute function private.saved_searches_limit();

create function private.listing_matches(l public.listings, f jsonb)
returns boolean
language sql
stable
set search_path = ''
as $$
  select (f ->> 'tipo' is null or l.kind::text = f ->> 'tipo')
     and (f ->> 'provincia' is null or l.province = f ->> 'provincia')
     and (coalesce(f ->> 'zona', 'es') = 'es' or private.community_of(l.province) = f ->> 'zona')
     and (f ->> 'ciudad' is null or position(lower(f ->> 'ciudad') in lower(l.city)) > 0)
     and (f ->> 'precio_min' is null
          or coalesce((case when f ->> 'tipo' = 'seeking' then l.max_budget else l.monthly_rent end) >= (f ->> 'precio_min')::int, false))
     and (f ->> 'precio_max' is null
          or coalesce((case when f ->> 'tipo' = 'seeking' then l.max_budget else l.monthly_rent end) <= (f ->> 'precio_max')::int, false))
     and (f ->> 'desde' is null or coalesce(f ->> 'tipo', '') = 'seeking' or coalesce(l.available_from <= (f ->> 'desde')::date, false))
     and (f ->> 'periodo' is null
          or l.rental_term::text = case f ->> 'periodo' when 'indefinido' then 'indefinite' when 'curso' then 'academic_year' else 'fixed' end)
     and (f ->> 'amueblado' is null or coalesce(l.furnished, false))
     and (f ->> 'gastos' is null or coalesce(l.bills_included, false))
     and (f ->> 'mascotas' is null or coalesce(l.rules ->> 'pets' = 'true', false))
     and (f ->> 'fumadores' is null or coalesce(l.rules ->> 'smoking' = 'true', false))
     and (f ->> 'firma' is null or l.signs_in_hommie);
$$;

create function private.listings_notify_searches()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  s record;
  v_new boolean;
  v_today int;
begin
  if new.status <> 'active' or (tg_op = 'UPDATE' and old.status = 'active') then
    return new;
  end if;
  for s in
    select q.id, q.user_id from public.saved_searches q
     where q.user_id <> new.owner_id
       and private.listing_matches(new, q.filters)
       and not private.is_suspended(q.user_id)
       and not exists (
         select 1 from public.blocks b
          where (b.blocker_id = q.user_id and b.blocked_id = new.owner_id)
             or (b.blocker_id = new.owner_id and b.blocked_id = q.user_id))
  loop
    -- Una vez por persona y anuncio, y como mucho 5 avisos al día.
    v_new := not exists (select 1 from public.saved_search_matches m where m.user_id = s.user_id and m.listing_id = new.id);
    select count(*) into v_today from public.saved_search_matches m
     where m.user_id = s.user_id and m.notified and m.created_at > now() - interval '24 hours';
    v_new := v_new and v_today < 5;
    insert into public.saved_search_matches (search_id, listing_id, user_id, notified)
    values (s.id, new.id, s.user_id, v_new)
    on conflict do nothing;
    if found and v_new then
      insert into public.notifications (user_id, kind, title, body, url)
      values (s.user_id, 'saved_search_match', 'Ha salido algo que buscas', new.title, '/anuncios/' || new.id);
    end if;
  end loop;
  return new;
end;
$$;
create trigger listings_notify_searches after insert or update of status on public.listings
  for each row execute function private.listings_notify_searches();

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
    'fee_failed', 'fee_no_entry_to_confirm',
    'move_out_to_sign', 'contract_ending',
    'substitute_requested', 'substitute_answered', 'saved_search_match'
  ));

-- Al borrar la cuenta se van sus alertas.
create function private.saved_searches_forget()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.saved_searches where user_id = new.id;
  return new;
end;
$$;
create trigger saved_searches_forget after update of deleted_at on public.profiles
  for each row when (old.deleted_at is null and new.deleted_at is not null)
  execute function private.saved_searches_forget();
