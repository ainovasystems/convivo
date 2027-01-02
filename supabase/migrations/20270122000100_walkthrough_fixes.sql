-- Arreglos de la prueba de principio a fin (2 de enero de 2027).

-- -----------------------------------------------------------------------------
-- 1. Las partes siguen viendo el anuncio cuando deja de estar publicado.
-- Al firmar el contrato el anuncio se pausa solo, y sin esto el inquilino perdía
-- la conversación (404), el título del contrato y el de sus reseñas.
-- -----------------------------------------------------------------------------
create function private.takes_part_in_listing(p_listing_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.interests i where i.listing_id = p_listing_id and i.from_user = (select auth.uid()))
      or exists (select 1 from public.stays s where s.listing_id = p_listing_id and s.guest_id = (select auth.uid()))
      or exists (
        select 1 from public.stay_participants p join public.stays s on s.id = p.stay_id
         where s.listing_id = p_listing_id and p.user_id = (select auth.uid()))
      or exists (
        select 1 from public.contract_cosigners k join public.contracts c on c.id = k.contract_id
         where c.listing_id = p_listing_id and k.user_id = (select auth.uid()));
$$;
revoke all on function private.takes_part_in_listing(uuid) from public;
grant execute on function private.takes_part_in_listing(uuid) to authenticated, service_role;

-- Solo pausados y cerrados: los activos ocultos (suspensión, plazo vencido) siguen sin verse.
create policy listings_select_participants on public.listings
  for select to authenticated
  using (status in ('paused', 'closed') and private.takes_part_in_listing(id));

-- -----------------------------------------------------------------------------
-- 2. Avisos en la app para lo que hasta ahora solo llegaba por email.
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
    'account_suspended', 'account_restored', 'counterpart_suspended', 'listing_paused',
    'fee_failed', 'fee_no_entry_to_confirm',
    'move_out_to_sign', 'contract_ending',
    'substitute_requested', 'substitute_answered', 'saved_search_match',
    'interest_received', 'interest_accepted', 'stay_to_confirm'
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
    'fee_failed', 'fee_no_entry_to_confirm',
    'move_out_to_sign', 'substitute_requested',
    'interest_received', 'stay_to_confirm'
  );
$$;

create function private.interests_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_title text;
  v_name text;
  v_row public.interests := case when tg_op = 'DELETE' then old else new end;
  v_url constant text := '/mensajes/' || v_row.id;
begin
  select owner_id, title into v_owner, v_title from public.listings where id = v_row.listing_id;
  if v_owner is null then
    return null;
  end if;
  if tg_op = 'INSERT' then
    select display_name into v_name from public.profiles where id = new.from_user;
    insert into public.notifications (user_id, kind, title, body, url)
    values (v_owner, 'interest_received', 'Nuevo interés en tu anuncio',
            left(format('%s te ha escrito sobre «%s». Acepta o rechaza en la conversación.', v_name, v_title), 1000), v_url);
    return null;
  end if;
  if tg_op = 'DELETE' or new.status <> 'pending' then
    perform private.resolve_notifications(v_owner, v_url, array['interest_received']);
  end if;
  if tg_op = 'UPDATE' and new.status = 'accepted' and old.status is distinct from 'accepted' then
    insert into public.notifications (user_id, kind, title, body, url)
    values (new.from_user, 'interest_accepted', 'Han aceptado tu interés',
            left(format('Ya puedes ver la dirección de «%s» en el anuncio y organizar la visita.', v_title), 1000), v_url);
  end if;
  return null;
end;
$$;
create trigger interests_notify
  after insert or delete or update of status on public.interests
  for each row execute function private.interests_notify();

-- Se mira al final de la transacción: la firma de un contrato crea la estancia y
-- la confirma a la vez, y ahí no hay nada que pedir.
create function private.stays_notify_proposed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_stay public.stays;
  v_to uuid;
  v_from text;
begin
  select * into v_stay from public.stays where id = new.id;
  if not found or v_stay.status <> 'proposed'
     or (v_stay.host_confirmed_at is null) = (v_stay.guest_confirmed_at is null) then
    return null;
  end if;
  v_to := case when v_stay.host_confirmed_at is null then v_stay.host_id else v_stay.guest_id end;
  select display_name into v_from from public.profiles
   where id = case when v_to = v_stay.host_id then v_stay.guest_id else v_stay.host_id end;
  insert into public.notifications (user_id, kind, title, body, url)
  values (v_to, 'stay_to_confirm', 'Confirma la estancia',
          left(format('%s ha registrado una estancia contigo. Confírmala si es correcta.', v_from), 1000),
          coalesce('/mensajes/' || v_stay.interest_id, '/mis-estancias'));
  return null;
end;
$$;
create constraint trigger stays_notify_proposed
  after insert on public.stays
  deferrable initially deferred
  for each row execute function private.stays_notify_proposed();

create function private.stays_resolve_proposed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url constant text := coalesce('/mensajes/' || old.interest_id, '/mis-estancias');
begin
  if new.status <> 'proposed' or new.host_confirmed_at is not null then
    perform private.resolve_notifications(new.host_id, v_url, array['stay_to_confirm']);
  end if;
  if new.status <> 'proposed' or new.guest_confirmed_at is not null then
    perform private.resolve_notifications(new.guest_id, v_url, array['stay_to_confirm']);
  end if;
  return null;
end;
$$;
create trigger stays_resolve_proposed
  after update on public.stays
  for each row execute function private.stays_resolve_proposed();

-- Abrir la conversación da por leídas sus novedades (no las que piden hacer algo: esas
-- dejan de contar cuando se hacen).
create or replace function public.mark_conversation_read(p_interest_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_interest_participant(p_interest_id) then
    raise exception 'Conversación no encontrada' using errcode = 'no_data_found';
  end if;
  insert into public.conversation_reads (interest_id, user_id, last_read_at)
  values (p_interest_id, (select auth.uid()), now())
  on conflict (interest_id, user_id) do update set last_read_at = excluded.last_read_at;
  update public.notifications set read_at = now()
   where user_id = (select auth.uid()) and read_at is null
     and kind = 'interest_accepted' and url = '/mensajes/' || p_interest_id;
end;
$$;
