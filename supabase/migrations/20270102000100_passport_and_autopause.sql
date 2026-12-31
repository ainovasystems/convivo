-- =============================================================================
-- Firmar con pasaporte y pausar el anuncio al firmar (aprobado por el usuario,
-- diciembre de 2026). El pasaporte está pendiente de revisión legal.
--
-- Compatible con el código anterior: la columna nueva tiene valor por defecto.
-- =============================================================================

alter table public.contract_parties
  add column id_type text not null default 'dni_nie'
    constraint contract_parties_id_type check (id_type in ('dni_nie', 'passport'));

alter table public.contract_parties drop constraint contract_parties_id_number;
alter table public.contract_parties
  add constraint contract_parties_id_number check (
    case id_type
      when 'dni_nie' then private.valid_spanish_id(id_number)
      -- Cada país tiene su formato: solo letras y cifras, con al menos una cifra.
      else id_number ~ '^[A-Z0-9]{5,20}$' and id_number ~ '[0-9]'
    end
  );

grant insert (id_type) on public.contract_parties to authenticated;
grant update (id_type) on public.contract_parties to authenticated;

-- -----------------------------------------------------------------------------
-- Al quedar firmado, el anuncio se pausa (se reactiva desde «Mis anuncios»).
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

create function private.contracts_pause_listing()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text;
begin
  update public.listings set status = 'paused'
   where id = new.listing_id and status = 'active'
  returning title into v_title;
  if v_title is not null then
    insert into public.notifications (user_id, kind, title, body, url)
    values (new.landlord_id, 'listing_paused', 'Hemos pausado tu anuncio',
            left(format('El contrato de «%s» está firmado, así que el anuncio ya no se muestra. Si sigue libre, reactívalo.', v_title), 1000),
            '/mis-anuncios');
  end if;
  return null;
end;
$$;

create trigger contracts_pause_listing
  after update of status on public.contracts
  for each row
  when (new.status = 'signed' and old.status is distinct from 'signed')
  execute function private.contracts_pause_listing();
