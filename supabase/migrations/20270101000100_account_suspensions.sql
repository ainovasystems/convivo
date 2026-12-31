-- =============================================================================
-- Suspensión de cuentas (auditoría del modelo, fallo 7).
--
-- Un admin suspende una cuenta con un motivo (DSA art. 17: se le comunica) y
-- puede levantar la suspensión. Mientras dura, la base de datos impide que esa
-- persona publique, escriba, proponga o confirme estancias, reseñe o firme, y
-- que la otra parte haga con ella nada nuevo. Lo ya firmado sigue: inventario,
-- fianza y liquidación no se tocan (son derechos de las dos partes).
--
-- Compatible con el código anterior: solo añade.
-- =============================================================================

create table public.account_suspensions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id),
  reason text not null constraint account_suspensions_reason_len check (char_length(reason) between 10 and 1000),
  suspended_at timestamptz not null default now(),
  suspended_by uuid references public.profiles (id),
  lifted_at timestamptz,
  lifted_by uuid references public.profiles (id),
  lift_note text constraint account_suspensions_note_len check (char_length(lift_note) <= 1000)
);
create unique index account_suspensions_one_active on public.account_suspensions (user_id) where lifted_at is null;

alter table public.account_suspensions enable row level security;
revoke all on public.account_suspensions from anon, authenticated;
grant select on public.account_suspensions to authenticated;
-- La persona ve las suyas (motivo incluido); los admins, todas. Nadie escribe
-- directamente: solo las RPC de abajo.
create policy account_suspensions_select_own on public.account_suspensions
  for select to authenticated using (user_id = (select auth.uid()));
create policy account_suspensions_select_admin on public.account_suspensions
  for select to authenticated using ((select private.is_admin()));

create function private.is_suspended(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.account_suspensions s where s.user_id = p_user and s.lifted_at is null);
$$;
grant execute on function private.is_suspended(uuid) to anon, authenticated, service_role;

-- Para que la web no enseñe el perfil de una cuenta suspendida (nunca el motivo).
create function public.is_account_suspended(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_suspended(p_user_id);
$$;
revoke execute on function public.is_account_suspended(uuid) from public;
grant execute on function public.is_account_suspended(uuid) to anon, authenticated;

-- Quien actúa no puede estar suspendido; la otra parte, tampoco.
-- check_violation y no insufficient_privilege: la app enseña este texto tal cual.
create function private.assert_can_act(p_others uuid[], p_other_message text default 'La otra cuenta no está disponible en este momento')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
begin
  -- Sin JWT (semilla, tareas de sistema) no se comprueba nada.
  if v_actor is null then
    return;
  end if;
  if private.is_suspended(v_actor) then
    raise exception 'Tu cuenta está suspendida. Tienes el motivo y cómo reclamar en «Mi cuenta».' using errcode = 'check_violation';
  end if;
  if exists (select 1 from unnest(p_others) as u where u is distinct from v_actor and private.is_suspended(u)) then
    raise exception '%', p_other_message using errcode = 'check_violation';
  end if;
end;
$$;
revoke execute on function private.assert_can_act(uuid[], text) from public, anon, authenticated;

create function private.suspension_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_from uuid;
begin
  -- El borrado de la propia cuenta tiene que funcionar siempre.
  if coalesce(current_setting('convivo.anonymizing', true), '') = 'on' then
    return new;
  end if;

  case tg_table_name
    when 'listings' then
      -- Pausar o cerrar lo propio sigue permitido. Cambios de admin o sistema, también.
      if (select auth.uid()) = new.owner_id and new.status in ('draft', 'active') then
        perform private.assert_can_act('{}');
      end if;
    when 'interests' then
      select owner_id into v_owner from public.listings where id = new.listing_id;
      if tg_op = 'INSERT' then
        perform private.assert_can_act(array[v_owner], 'El anuncio no está activo');
      elsif new.status = 'accepted' and old.status is distinct from new.status then
        perform private.assert_can_act(array[v_owner, new.from_user]);
      end if;
    when 'messages' then
      select i.from_user, l.owner_id into v_from, v_owner
        from public.interests i join public.listings l on l.id = i.listing_id
       where i.id = new.interest_id;
      perform private.assert_can_act(array[v_from, v_owner], 'Esta conversación está cerrada');
    when 'stays' then
      -- Cancelar o terminar una estancia sigue permitido.
      if tg_op = 'INSERT'
         or (new.status = 'active' and old.status is distinct from new.status)
         or new.host_confirmed_at is distinct from old.host_confirmed_at
         or new.guest_confirmed_at is distinct from old.guest_confirmed_at then
        perform private.assert_can_act(array[new.host_id, new.guest_id]);
      end if;
    when 'stay_participants' then
      perform private.assert_can_act(array[new.user_id, new.added_by]);
    when 'reviews' then
      if tg_op = 'INSERT' then
        perform private.assert_can_act('{}');
      end if;
    when 'review_responses' then
      perform private.assert_can_act('{}');
    when 'contracts' then
      -- Cancelar sigue permitido.
      if tg_op = 'INSERT' or new.status <> 'cancelled' then
        perform private.assert_can_act(array[new.landlord_id, new.tenant_id]);
      end if;
  end case;
  return new;
end;
$$;

-- El nombre empieza por «aa_» para que se ejecute antes que el resto de guardas
-- (Postgres ordena los triggers por nombre): quien está suspendido lo lee primero.
create trigger aa_suspension_guard before insert or update on public.listings
  for each row execute function private.suspension_guard();
create trigger aa_suspension_guard before insert or update on public.interests
  for each row execute function private.suspension_guard();
create trigger aa_suspension_guard before insert on public.messages
  for each row execute function private.suspension_guard();
create trigger aa_suspension_guard before insert or update on public.stays
  for each row execute function private.suspension_guard();
create trigger aa_suspension_guard before insert or update on public.stay_participants
  for each row execute function private.suspension_guard();
create trigger aa_suspension_guard before insert on public.reviews
  for each row execute function private.suspension_guard();
create trigger aa_suspension_guard before insert on public.review_responses
  for each row execute function private.suspension_guard();
create trigger aa_suspension_guard before insert or update on public.contracts
  for each row execute function private.suspension_guard();

-- Los anuncios de una cuenta suspendida dejan de verse (su dueño sí los ve).
drop policy listings_select_active on public.listings;
create policy listings_select_active on public.listings
  for select to anon, authenticated
  using (status = 'active' and (rules_deadline is null or rules_deadline > now()) and not private.is_suspended(owner_id));

-- La conversación con una cuenta suspendida se ve cerrada para las dos partes.
create or replace function public.conversation_closed(p_interest_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select private.is_blocked_between(i.from_user, l.owner_id)
           or private.is_suspended(i.from_user) or private.is_suspended(l.owner_id)
      from public.interests i join public.listings l on l.id = i.listing_id
     where i.id = p_interest_id
       and (select auth.uid()) in (i.from_user, l.owner_id)
  ), false);
$$;

-- -----------------------------------------------------------------------------
-- Avisos y registro de moderación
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
    'stay_to_close', 'review_hidden', 'review_restored', 'listing_hidden',
    'account_suspended', 'account_restored', 'counterpart_suspended', 'listing_paused'
  ));

alter table public.moderation_log drop constraint moderation_log_action;
alter table public.moderation_log
  add constraint moderation_log_action check (action in (
    'report_dismissed', 'report_resolved', 'review_deleted', 'listing_flag_dismissed', 'listing_flag_actioned',
    'notice_actioned', 'notice_rejected', 'listing_closed', 'account_suspended', 'account_restored'
  ));
alter table public.moderation_log drop constraint moderation_log_target_type;
alter table public.moderation_log
  add constraint moderation_log_target_type check (target_type in ('report', 'review', 'listing_flag', 'notice', 'listing', 'account'));

-- Avisa a quien estaba hablando o tenía un contrato pendiente con esa persona.
create function private.notify_counterparts_of_suspension(p_user uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, kind, title, body, url)
  select distinct c.other, 'counterpart_suspended', 'Hemos suspendido una cuenta con la que hablabas',
         'No le envíes dinero ni documentos. Si ya lo has hecho, guarda la conversación y los justificantes y denúncialo a la policía.',
         '/mensajes/' || c.interest_id
    from (
      select i.id as interest_id, case when i.from_user = p_user then l.owner_id else i.from_user end as other
        from public.interests i join public.listings l on l.id = i.listing_id
       where i.status in ('pending', 'accepted') and p_user in (i.from_user, l.owner_id)
    ) c;
$$;
revoke execute on function private.notify_counterparts_of_suspension(uuid) from public, anon, authenticated;

create function public.admin_suspend_account(p_user_id uuid, p_reason text)
returns public.account_suspensions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.account_suspensions%rowtype;
begin
  if not private.is_admin() then
    raise exception 'Solo administradores' using errcode = 'insufficient_privilege';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) not between 10 and 1000 then
    raise exception 'Explica el motivo (entre 10 y 1000 caracteres): se le enviará a la persona' using errcode = 'check_violation';
  end if;
  if not exists (select 1 from public.profiles p where p.id = p_user_id and p.deleted_at is null) then
    raise exception 'Esa cuenta no existe' using errcode = 'no_data_found';
  end if;
  if exists (select 1 from public.admin_users a where a.user_id = p_user_id) then
    raise exception 'No se puede suspender a un administrador' using errcode = 'check_violation';
  end if;
  if private.is_suspended(p_user_id) then
    raise exception 'Esa cuenta ya está suspendida' using errcode = 'check_violation';
  end if;
  insert into public.account_suspensions (user_id, reason, suspended_by)
  values (p_user_id, btrim(p_reason), (select auth.uid()))
  returning * into v_row;

  insert into public.notifications (user_id, kind, title, body, url)
  values (p_user_id, 'account_suspended', 'Hemos suspendido tu cuenta',
          left('Motivo: ' || btrim(p_reason) || ' Puedes reclamar escribiendo a info@hommie.es.', 1000), '/cuenta');
  perform private.notify_counterparts_of_suspension(p_user_id);
  perform private.log_moderation('account_suspended', 'account', p_user_id, btrim(p_reason));
  return v_row;
end;
$$;
revoke execute on function public.admin_suspend_account(uuid, text) from public, anon;
grant execute on function public.admin_suspend_account(uuid, text) to authenticated;

create function public.admin_lift_suspension(p_user_id uuid, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Solo administradores' using errcode = 'insufficient_privilege';
  end if;
  if p_note is null or char_length(btrim(p_note)) not between 5 and 1000 then
    raise exception 'Explica brevemente por qué se levanta' using errcode = 'check_violation';
  end if;
  update public.account_suspensions
     set lifted_at = now(), lifted_by = (select auth.uid()), lift_note = btrim(p_note)
   where user_id = p_user_id and lifted_at is null;
  if not found then
    raise exception 'Esa cuenta no está suspendida' using errcode = 'check_violation';
  end if;
  insert into public.notifications (user_id, kind, title, body, url)
  values (p_user_id, 'account_restored', 'Tu cuenta vuelve a estar activa', 'Hemos levantado la suspensión.', '/cuenta');
  perform private.log_moderation('account_restored', 'account', p_user_id, btrim(p_note));
end;
$$;
revoke execute on function public.admin_lift_suspension(uuid, text) from public, anon;
grant execute on function public.admin_lift_suspension(uuid, text) to authenticated;

-- Borrar la cuenta y volver con el mismo email no quita la suspensión.
create function private.inherit_suspension()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.restored_from is not null and private.is_suspended(new.restored_from) then
    insert into public.account_suspensions (user_id, reason, suspended_by)
    select new.id, s.reason, s.suspended_by
      from public.account_suspensions s
     where s.user_id = new.restored_from and s.lifted_at is null
    on conflict do nothing;
  end if;
  return null;
end;
$$;
create trigger profiles_inherit_suspension
  after insert or update of restored_from on public.profiles
  for each row execute function private.inherit_suspension();
