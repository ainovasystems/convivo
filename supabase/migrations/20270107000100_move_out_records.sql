-- =============================================================================
-- Acta de salida: documento escrito que firman las dos partes al terminar el
-- alquiler, con la fecha de entrega de llaves y el estado de la vivienda
-- (art. 36.7 LAU tras el RDL 29/2026; texto pendiente de revisión del abogado).
--
-- Cualquiera de las dos la redacta; si el texto cambia, se anulan las firmas.
-- Firmada por las dos queda inmutable para cualquier rol.
-- =============================================================================

create table public.move_out_records (
  contract_id uuid primary key references public.contracts (id) on delete cascade,
  keys_on date not null,
  dwelling_state text not null constraint move_out_state_len check (char_length(btrim(dwelling_state)) between 20 and 3000),
  document_text text not null,
  document_hash text not null,
  landlord_signed_at timestamptz,
  landlord_signed_name text,
  tenant_signed_at timestamptz,
  tenant_signed_name text,
  updated_at timestamptz not null default now()
);
alter table public.move_out_records enable row level security;
revoke all on public.move_out_records from anon, authenticated;
grant select on public.move_out_records to authenticated;
grant select on public.move_out_records to service_role;
create policy move_out_records_parties on public.move_out_records
  for select to authenticated using (private.is_contract_party(contract_id));

create function private.move_out_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.landlord_signed_at is not null and old.tenant_signed_at is not null then
    raise exception 'El acta firmada por las dos partes no se puede cambiar ni borrar' using errcode = 'check_violation';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
-- Solo UPDATE: el borrado de un contrato (cascada) no debe quedar bloqueado; nadie tiene permiso de DELETE.
create trigger move_out_guard before update on public.move_out_records
  for each row execute function private.move_out_guard();

create function public.save_move_out(p_contract_id uuid, p_keys_on date, p_state text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_c public.contracts%rowtype;
  v_text text;
  v_state text := btrim(coalesce(p_state, ''));
begin
  select * into v_c from public.contracts where id = p_contract_id;
  if v_actor is null or v_c.id is null or v_actor not in (v_c.landlord_id, v_c.tenant_id) then
    raise exception 'Contrato no encontrado' using errcode = 'no_data_found';
  end if;
  if v_c.status <> 'signed' then
    raise exception 'El acta de salida se hace con el contrato firmado' using errcode = 'check_violation';
  end if;
  if char_length(v_state) not between 20 and 3000 then
    raise exception 'Describe el estado de la vivienda (entre 20 y 3000 caracteres)' using errcode = 'check_violation';
  end if;
  if p_keys_on is null or p_keys_on < coalesce(nullif(v_c.terms ->> 'start_date', '')::date, p_keys_on)
     or p_keys_on > private.today_es() + 60 then
    raise exception 'La fecha de entrega de llaves no es válida' using errcode = 'check_violation';
  end if;

  v_text := 'ACTA DE SALIDA' || E'\n\n'
    || 'Parte arrendadora: ' || coalesce(v_c.terms ->> 'landlord_name', '') || E'\n'
    || 'Parte arrendataria: ' || coalesce(v_c.terms ->> 'tenant_name', '') || E'\n'
    || 'Vivienda: ' || coalesce(nullif(v_c.terms ->> 'address', ''), 'la del contrato') || E'\n'
    || 'Contrato firmado en Hommie, huella del texto: ' || coalesce(v_c.document_hash, '') || E'\n\n'
    || 'Las dos partes dan por terminado el arrendamiento con la entrega de las llaves el '
    || to_char(p_keys_on, 'DD/MM/YYYY') || '.' || E'\n\n'
    || 'Estado de la vivienda en la entrega:' || E'\n' || v_state || E'\n\n'
    || 'Firmar esta acta no renuncia a ningún derecho sobre la fianza ni sobre daños que no pudieran verse en la entrega.';

  insert into public.move_out_records as m (contract_id, keys_on, dwelling_state, document_text, document_hash)
  values (p_contract_id, p_keys_on, v_state, v_text, encode(sha256(convert_to(v_text, 'UTF8')), 'hex'))
  on conflict (contract_id) do update
    set keys_on = excluded.keys_on, dwelling_state = excluded.dwelling_state, document_text = excluded.document_text,
        document_hash = excluded.document_hash, updated_at = now(),
        landlord_signed_at = null, landlord_signed_name = null, tenant_signed_at = null, tenant_signed_name = null
  where m.document_hash is distinct from excluded.document_hash;
end;
$$;
revoke execute on function public.save_move_out(uuid, date, text) from public, anon;
grant execute on function public.save_move_out(uuid, date, text) to authenticated;

create function public.sign_move_out(p_contract_id uuid, p_full_name text, p_document_hash text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_c public.contracts%rowtype;
  v_m public.move_out_records%rowtype;
  v_expected text;
  v_landlord boolean;
begin
  select * into v_c from public.contracts where id = p_contract_id;
  select * into v_m from public.move_out_records where contract_id = p_contract_id for update;
  if v_actor is null or v_m.contract_id is null or v_actor not in (v_c.landlord_id, v_c.tenant_id) then
    raise exception 'Acta no encontrada' using errcode = 'no_data_found';
  end if;
  if v_m.document_hash is distinct from p_document_hash then
    raise exception 'El acta ha cambiado: léela otra vez antes de firmar' using errcode = 'check_violation';
  end if;
  v_landlord := v_actor = v_c.landlord_id;
  v_expected := case when v_landlord then v_c.terms ->> 'landlord_name' else v_c.terms ->> 'tenant_name' end;
  if lower(regexp_replace(btrim(coalesce(p_full_name, '')), '\s+', ' ', 'g'))
     is distinct from lower(regexp_replace(btrim(coalesce(v_expected, '')), '\s+', ' ', 'g')) then
    raise exception 'Escribe tu nombre tal como figura en el contrato' using errcode = 'check_violation';
  end if;
  if (v_landlord and v_m.landlord_signed_at is not null) or (not v_landlord and v_m.tenant_signed_at is not null) then
    return;
  end if;
  if v_landlord then
    update public.move_out_records set landlord_signed_at = now(), landlord_signed_name = v_expected where contract_id = p_contract_id;
  else
    update public.move_out_records set tenant_signed_at = now(), tenant_signed_name = v_expected where contract_id = p_contract_id;
  end if;
  update public.notifications set resolved_at = now()
   where user_id = v_actor and kind = 'move_out_to_sign' and url = '/contratos/' || p_contract_id || '/acta' and resolved_at is null;
  if (v_landlord and v_m.tenant_signed_at is null) or (not v_landlord and v_m.landlord_signed_at is null) then
    insert into public.notifications (user_id, kind, title, body, url)
    values (case when v_landlord then v_c.tenant_id else v_c.landlord_id end, 'move_out_to_sign', 'Firma el acta de salida',
            'La otra parte ya ha firmado el acta con el estado de la vivienda. Léela y firma si estás de acuerdo.',
            '/contratos/' || p_contract_id || '/acta');
  end if;
end;
$$;
revoke execute on function public.sign_move_out(uuid, text, text) from public, anon;
grant execute on function public.sign_move_out(uuid, text, text) to authenticated;

-- Aviso a las dos partes un mes antes de que acabe un contrato con fecha de fin (una vez).
create table public.contract_end_notices (
  contract_id uuid primary key references public.contracts (id) on delete cascade,
  sent_at timestamptz not null default now()
);
alter table public.contract_end_notices enable row level security;
revoke all on public.contract_end_notices from anon, authenticated;

create function public.contract_end_notices_run()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count int;
begin
  with due as (
    insert into public.contract_end_notices (contract_id)
    select c.id from public.contracts c
     where c.status = 'signed'
       and nullif(c.terms ->> 'end_date', '')::date between private.today_es() and private.today_es() + 30
    on conflict do nothing
    returning contract_id
  ), sent as (
    insert into public.notifications (user_id, kind, title, body, url)
    select u.user_id, 'contract_ending', 'Tu contrato termina pronto',
           'Termina el ' || to_char((c.terms ->> 'end_date')::date, 'DD/MM/YYYY')
             || '. Al entregar las llaves, haced el inventario de salida y firmad el acta.',
           '/contratos/' || c.id || '/acta'
      from due join public.contracts c on c.id = due.contract_id
     cross join lateral (values (c.landlord_id), (c.tenant_id)) as u(user_id)
     where u.user_id is not null
  )
  select count(*) into v_count from due;
  return v_count;
end;
$$;
revoke execute on function public.contract_end_notices_run() from public, anon, authenticated;
grant execute on function public.contract_end_notices_run() to service_role;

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
    'move_out_to_sign', 'contract_ending'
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
    'move_out_to_sign'
  );
$$;
