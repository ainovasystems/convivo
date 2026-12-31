-- Avisos al móvil (app de Google Play y App Store): qué móviles tiene cada persona.
-- El identificador lo da el servicio de avisos de Expo; no es un dato de contacto.
-- Solo se escribe por RPC. La web lo lee con service_role para enviar.

create table public.push_devices (
  token text primary key
    constraint push_devices_token_format check (token ~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,200}\]$'),
  -- Cuelga de auth.users (no del perfil, que se conserva anonimizado al borrar la cuenta).
  user_id uuid not null references auth.users (id) on delete cascade,
  platform text not null constraint push_devices_platform check (platform in ('ios', 'android')),
  updated_at timestamptz not null default now()
);
create index push_devices_user_idx on public.push_devices (user_id, updated_at desc);

alter table public.push_devices enable row level security;
revoke all on public.push_devices from anon, authenticated;
grant select on public.push_devices to authenticated;
grant select, delete on public.push_devices to service_role;

create policy push_devices_select_own on public.push_devices
  for select to authenticated using (user_id = (select auth.uid()));

-- Alta: el móvil pasa a ser de quien tiene la sesión ahora. Como mucho 10 por persona.
create function public.register_push_device(p_token text, p_platform text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'Inicia sesión' using errcode = '42501';
  end if;
  insert into public.push_devices (token, user_id, platform)
  values (p_token, v_user, p_platform)
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();

  delete from public.push_devices
   where user_id = v_user
     and token not in (
       select d.token from public.push_devices d
        where d.user_id = v_user
        order by d.updated_at desc, (d.token = p_token) desc
        limit 10
     );
end;
$$;

-- Baja al cerrar sesión. Sin sesión (ya se ha salido): basta conocer el identificador,
-- que solo tiene ese móvil, y lo único que permite es dejar de avisarle.
create function public.unregister_push_device(p_token text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.push_devices where token = p_token;
$$;

revoke all on function public.register_push_device(text, text) from public, anon, authenticated;
revoke all on function public.unregister_push_device(text) from public, anon, authenticated;
grant execute on function public.register_push_device(text, text) to authenticated;
grant execute on function public.unregister_push_device(text) to anon, authenticated;
