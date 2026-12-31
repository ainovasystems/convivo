-- =============================================================================
-- «Proponer sustituto»: quien alquila avisa de que quiere irse antes y propone
-- que se busque sustituto. Si el casero acepta, el anuncio vuelve a publicarse.
-- No cambia ni termina el contrato firmado.
--
-- Y saber por qué canal llega cada propietario (lo que venía en el enlace de
-- registro, sin cookies).
-- =============================================================================

create table public.substitution_requests (
  contract_id uuid primary key references public.contracts (id) on delete cascade,
  requested_by uuid not null references public.profiles (id),
  leave_on date not null,
  note text not null default '' constraint substitution_note_len check (char_length(note) <= 500),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  answered_at timestamptz
);
alter table public.substitution_requests enable row level security;
revoke all on public.substitution_requests from anon, authenticated;
grant select on public.substitution_requests to authenticated, service_role;
create policy substitution_requests_parties on public.substitution_requests
  for select to authenticated using (private.is_contract_party(contract_id));

create function public.request_substitute(p_contract_id uuid, p_leave_on date, p_note text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_c public.contracts%rowtype;
begin
  select * into v_c from public.contracts where id = p_contract_id;
  if v_c.id is null or v_c.tenant_id is distinct from (select auth.uid()) or v_c.status <> 'signed' then
    raise exception 'Contrato no encontrado' using errcode = 'no_data_found';
  end if;
  if p_leave_on is null or p_leave_on < private.today_es() then
    raise exception 'Pon la fecha en la que te irías' using errcode = 'check_violation';
  end if;
  insert into public.substitution_requests as s (contract_id, requested_by, leave_on, note)
  values (p_contract_id, v_c.tenant_id, p_leave_on, btrim(coalesce(p_note, '')))
  on conflict (contract_id) do update
    set leave_on = excluded.leave_on, note = excluded.note, status = 'pending', answered_at = null, created_at = now()
    where s.status <> 'accepted';
  if found then
    insert into public.notifications (user_id, kind, title, body, url)
    values (v_c.landlord_id, 'substitute_requested', 'Tu inquilino propone un sustituto',
            'Quiere irse antes y que se busque a otra persona. Responde en el contrato.', '/contratos/' || p_contract_id);
  end if;
end;
$$;
revoke execute on function public.request_substitute(uuid, date, text) from public, anon;
grant execute on function public.request_substitute(uuid, date, text) to authenticated;

create function public.answer_substitute(p_contract_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_c public.contracts%rowtype;
  v_s public.substitution_requests%rowtype;
begin
  select * into v_c from public.contracts where id = p_contract_id;
  if v_c.id is null or v_c.landlord_id is distinct from (select auth.uid()) then
    raise exception 'Contrato no encontrado' using errcode = 'no_data_found';
  end if;
  select * into v_s from public.substitution_requests where contract_id = p_contract_id for update;
  if v_s.contract_id is null or v_s.status <> 'pending' then
    raise exception 'No hay ninguna propuesta pendiente' using errcode = 'check_violation';
  end if;
  if p_accept then
    update public.listings set status = 'active' where id = v_c.listing_id and status = 'paused';
  end if;
  update public.substitution_requests
     set status = case when p_accept then 'accepted' else 'declined' end, answered_at = now()
   where contract_id = p_contract_id;
  update public.notifications set resolved_at = now()
   where user_id = v_c.landlord_id and kind = 'substitute_requested'
     and url = '/contratos/' || p_contract_id and resolved_at is null;
  insert into public.notifications (user_id, kind, title, body, url)
  values (v_c.tenant_id, 'substitute_answered',
          case when p_accept then 'Tu casero busca sustituto' else 'Tu casero no acepta buscar sustituto' end,
          case when p_accept then 'El anuncio vuelve a estar publicado: puedes compartirlo. Tu contrato sigue igual hasta que acordéis otra cosa por escrito.'
               else 'Tu contrato sigue igual. Podéis hablarlo en la conversación.' end,
          '/contratos/' || p_contract_id);
end;
$$;
revoke execute on function public.answer_substitute(uuid, boolean) from public, anon;
grant execute on function public.answer_substitute(uuid, boolean) to authenticated;

-- Cuántos propietarios (con algún anuncio) llegaron por cada enlace.
create function public.admin_landlord_channels()
returns table (channel text, landlords bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(u.raw_user_meta_data ->> 'signup_channel', 'directo'), count(*)
    from auth.users u
   where private.is_admin()
     and exists (select 1 from public.listings l where l.owner_id = u.id and l.kind <> 'seeking' and l.status <> 'draft')
   group by 1
   order by 2 desc;
$$;
revoke execute on function public.admin_landlord_channels() from public, anon;
grant execute on function public.admin_landlord_channels() to authenticated;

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
    'substitute_requested', 'substitute_answered'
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
    'move_out_to_sign', 'substitute_requested'
  );
$$;
