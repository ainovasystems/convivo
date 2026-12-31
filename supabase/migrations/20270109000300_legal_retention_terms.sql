-- =============================================================================
-- Auditoría legal: borrar las huellas caducadas de cuentas borradas (RGPD art.
-- 5.1.e) y guardar la aceptación de las condiciones donde el usuario no pueda
-- cambiarla. Solo añade: el código anterior sigue funcionando.
-- =============================================================================
create table public.terms_acceptances (
  user_id uuid not null references public.profiles (id),
  version text not null check (char_length(version) between 1 and 60),
  accepted_at timestamptz not null default now(),
  primary key (user_id, version)
);
alter table public.terms_acceptances enable row level security;
revoke all on public.terms_acceptances from anon, authenticated;
grant select on public.terms_acceptances to authenticated;
create policy terms_acceptances_select_own on public.terms_acceptances
  for select to authenticated using (user_id = (select auth.uid()));

-- La fecha la pone la base de datos, no el navegador.
create function private.record_terms_acceptance()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if nullif(left(new.raw_user_meta_data ->> 'terms_version', 60), '') is not null then
    insert into public.terms_acceptances (user_id, version)
    values (new.id, left(new.raw_user_meta_data ->> 'terms_version', 60))
    on conflict do nothing;
  end if;
  return new;
end;
$$;
revoke execute on function private.record_terms_acceptance() from public, anon, authenticated;
-- Va después de on_auth_user_created (orden alfabético), que crea el perfil.
create trigger on_auth_user_terms
  after insert on auth.users
  for each row execute function private.record_terms_acceptance();

insert into public.terms_acceptances (user_id, version, accepted_at)
select u.id, left(u.raw_user_meta_data ->> 'terms_version', 60), u.created_at
  from auth.users u
  join public.profiles p on p.id = u.id
 where nullif(u.raw_user_meta_data ->> 'terms_version', '') is not null
on conflict do nothing;

-- La tarea diaria ya llama a esta función: ahora también purga las huellas caducadas.
create or replace function public.contracts_purge_run()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from private.deleted_account_traces where expires_at < now();
  return private.purge_cancelled_contracts();
end;
$$;
