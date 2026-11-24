-- =============================================================================
-- Arreglos de la auditoría (4B): chat, fechas pasadas y moderación.
-- Ver docs/AUDITORIA-PRUEBAS-2026-11.md, menores 17 y 18 y dudas 1, 2, 3 y 5.
--
--  1. Bloquear en el chat: quien está bloqueado ve la conversación cerrada (no
--     se le dice que hay un bloqueo). Un bloqueo ya no impide reseñar una
--     estancia confirmada: lo que ya existe entre las dos personas no se toca.
--  2. Estancias y contratos registrados con fechas pasadas: `registered_late`.
--     Sus reseñas se abren 7 días después del registro (la doble confirmación)
--     y llevan la etiqueta «Registrada a posteriori».
--  3. Estancias con la fecha de fin pasada: aviso «Te toca» para cerrarlas.
--  4. Ocultación cautelar: aviso al autor de la reseña, y su estado real.
--
-- Compatible con el código anterior: solo añade columnas y funciones, y las
-- funciones que cambian conservan su firma.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Avisos nuevos
-- -----------------------------------------------------------------------------
alter table public.notifications drop constraint notifications_kind;
alter table public.notifications
  add constraint notifications_kind check (kind in (
    'review_window_opened', 'review_window_closing', 'report_decision', 'content_removed',
    'contract_to_sign', 'contract_signed', 'contract_cancelled',
    'inventory_to_confirm', 'inventory_confirmed',
    'deposit_recorded', 'deposit_keys_declared', 'deposit_keys_confirmed',
    'deposit_return_closing', 'deposit_return_overdue',
    'deposit_return_marked', 'deposit_return_confirmed', 'deposit_return_disputed',
    'deposit_keys_reminder', 'deposit_keys_unconfirmed_due',
    'settlement_sent', 'settlement_answered', 'settlement_reopened', 'settlement_to_confirm', 'settlement_locked',
    'stay_to_close', 'review_hidden', 'review_restored'
  ));

-- «Cerrar la estancia» pide acción: se añade a la única lista.
create or replace function private.notification_needs_action(p_kind text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_kind in (
    'contract_to_sign',
    'inventory_to_confirm',
    'deposit_keys_declared', 'deposit_keys_reminder', 'deposit_keys_unconfirmed_due',
    'deposit_return_closing', 'deposit_return_overdue',
    'deposit_return_marked', 'deposit_return_disputed',
    'settlement_sent', 'settlement_answered', 'settlement_to_confirm',
    'stay_to_close'
  );
$$;

-- =============================================================================
-- 1 · Bloqueos en el chat
-- =============================================================================
create or replace function private.messages_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from uuid;
  v_owner uuid;
  v_status public.interest_status;
begin
  select i.from_user, l.owner_id, i.status into v_from, v_owner, v_status
    from public.interests i
    join public.listings l on l.id = i.listing_id
   where i.id = new.interest_id;

  if new.sender_id not in (v_from, v_owner) then
    raise exception 'No formas parte de esta conversación' using errcode = 'insufficient_privilege';
  end if;
  if v_status not in ('pending', 'accepted') then
    raise exception 'Esta conversación está cerrada' using errcode = 'check_violation';
  end if;
  if private.is_blocked_between(v_from, v_owner) then
    -- (4B) Mismo mensaje que una conversación cerrada: no se dice que hay un bloqueo.
    raise exception 'Esta conversación está cerrada' using errcode = 'check_violation';
  end if;

  new.created_at := now();
  return new;
end;
$$;

create or replace function private.interests_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_status public.listing_status;
begin
  select owner_id, status into v_owner, v_status
    from public.listings where id = new.listing_id;

  if v_owner is null then
    raise exception 'El anuncio no existe' using errcode = 'foreign_key_violation';
  end if;
  if v_owner = new.from_user then
    raise exception 'No puedes mostrar interés en tu propio anuncio' using errcode = 'check_violation';
  end if;
  if v_status <> 'active' then
    raise exception 'El anuncio no está activo' using errcode = 'check_violation';
  end if;
  if private.is_blocked_between(v_owner, new.from_user) then
    -- (4B) Mensaje neutro: no se dice que hay un bloqueo. (Con «insufficient_privilege»
    -- la app enseñaría su texto genérico de permisos en vez de este.)
    raise exception 'Ahora mismo no puedes escribir sobre este anuncio' using errcode = 'check_violation';
  end if;

  new.status := 'pending';
  new.decided_at := null;
  new.created_at := now();
  return new;
end;
$$;

-- ¿Está cerrada esta conversación por un bloqueo (en cualquier dirección)?
-- Solo para sus dos participantes. No dice quién bloqueó a quién: quien bloquea
-- ya lo sabe por su propia lista (`blocks`), y a la otra persona no se le dice.
create function public.conversation_closed(p_interest_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select private.is_blocked_between(i.from_user, l.owner_id)
      from public.interests i
      join public.listings l on l.id = i.listing_id
     where i.id = p_interest_id
       and (select auth.uid()) in (i.from_user, l.owner_id)
  ), false);
$$;
revoke execute on function public.conversation_closed(uuid) from public, anon;
grant execute on function public.conversation_closed(uuid) to authenticated;

-- =============================================================================
-- 2 · Estancias y contratos registrados con fechas pasadas
-- =============================================================================
alter table public.stays add column registered_late boolean not null default false;
comment on column public.stays.registered_late is
  'Registrada a posteriori: al registrarla, la fecha de inicio ya había pasado. Sus reseñas se abren 7 días después de la doble confirmación.';

alter table public.reviews add column registered_late boolean not null default false;
comment on column public.reviews.registered_late is
  'La estancia de esta reseña se registró a posteriori (copiado de stays.registered_late al escribirla; inmutable).';

-- Se decide al registrar la estancia y no cambia después. Fecha de referencia:
--   * estancia propuesta en el chat: el día en que se propone;
--   * estancia creada al firmar un contrato: el día en que el casero lo envió
--     (firmar unos días después de la entrada no la convierte en «a posteriori»).
-- Las altas de sistema (seed, service_role) conservan el valor que traigan.
create function private.stays_registered_late()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ref date := private.today_es();
  v_sent timestamptz;
begin
  if (select auth.uid()) is null then
    return new;
  end if;
  if current_setting('convivo.contract_rpc', true) = 'on' and new.interest_id is not null then
    select c.sent_at into v_sent
      from public.contracts c
     where c.interest_id = new.interest_id and c.status = 'sent' and c.sent_at is not null
     order by c.sent_at desc
     limit 1;
    if v_sent is not null then
      v_ref := (v_sent at time zone 'Europe/Madrid')::date;
    end if;
  end if;
  new.registered_late := new.start_date < v_ref;
  return new;
end;
$$;
-- Se llama «stays_registered_late» para ejecutarse después de «stays_before_insert».
create trigger stays_registered_late
  before insert on public.stays
  for each row execute function private.stays_registered_late();

-- Ventana de reseña: igual que antes, salvo que en una estancia registrada a
-- posteriori ninguna apertura es anterior a la doble confirmación + 7 días.
create or replace function private.review_window_opens_at(p_stay public.stays)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  with f as (
    select p_stay.activated_at
           + case when p_stay.registered_late then interval '7 days' else interval '0' end as floor_at
  ),
  o as (
    select greatest(f.floor_at, ((p_stay.start_date + 30)::timestamp at time zone 'Europe/Madrid')) as o1,
           greatest(f.floor_at, (p_stay.end_date::timestamp at time zone 'Europe/Madrid')) as o2
      from f
  ),
  openings as (
    select o1 as t from o where p_stay.end_date is null or p_stay.end_date >= p_stay.start_date + 30
    union all
    select o2 from o where p_stay.end_date is not null
  )
  select case
    when p_stay.status in ('active', 'ended') and p_stay.activated_at is not null then
      (select coalesce(max(t) filter (where t <= now()), min(t)) from openings)
  end;
$$;

-- Alta de reseña: como estaba, sin el veto por bloqueo y con la etiqueta.
create or replace function private.reviews_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_stay public.stays%rowtype;
  v_author_role text;
  v_subject_role text;
  v_other uuid;
  v_opens timestamptz;
  v_counterpart_exists boolean;
begin
  if v_actor is not null and new.author_id is distinct from v_actor then
    raise exception 'Solo puedes publicar reseñas en tu nombre' using errcode = 'insufficient_privilege';
  end if;

  select * into v_stay from public.stays where id = new.stay_id;

  -- a) estancia confirmada por ambas partes
  if v_stay.id is null
     or v_stay.status not in ('active', 'ended')
     or v_stay.host_confirmed_at is null
     or v_stay.guest_confirmed_at is null then
    raise exception 'Solo se puede reseñar una estancia confirmada por ambas partes'
      using errcode = 'check_violation';
  end if;

  -- a) el autor forma parte de la estancia
  v_author_role := case
    when new.author_id = v_stay.host_id then 'host'
    when new.author_id = v_stay.guest_id then 'guest'
    when exists (
      select 1 from public.stay_participants
       where stay_id = v_stay.id and user_id = new.author_id and confirmed_at is not null
    ) then 'flatmate'
  end;
  if v_author_role is null then
    raise exception 'No formas parte de esta estancia' using errcode = 'insufficient_privilege';
  end if;

  -- Relación permitida
  if new.subject_type = 'listing' then
    if v_author_role <> 'guest' or new.subject_listing_id is distinct from v_stay.listing_id then
      raise exception 'Solo el inquilino puede reseñar el inmueble de su estancia' using errcode = 'check_violation';
    end if;
    new.relationship := 'tenant_to_listing';
    v_other := v_stay.host_id;
  else
    v_subject_role := case
      when new.subject_user_id = v_stay.host_id then 'host'
      when new.subject_user_id = v_stay.guest_id then 'guest'
      when exists (
        select 1 from public.stay_participants
         where stay_id = v_stay.id and user_id = new.subject_user_id and confirmed_at is not null
      ) then 'flatmate'
    end;

    new.relationship := case
      when v_author_role = 'guest' and v_subject_role = 'host' then 'tenant_to_landlord'
      when v_author_role = 'host' and v_subject_role = 'guest' then 'landlord_to_tenant'
      when v_author_role in ('guest', 'flatmate') and v_subject_role in ('guest', 'flatmate')
           and new.author_id <> new.subject_user_id then 'flatmate_to_flatmate'
    end::public.review_relationship;

    if new.relationship is null then
      raise exception 'Esa relación no se puede reseñar en esta estancia' using errcode = 'check_violation';
    end if;
    v_other := new.subject_user_id;
  end if;

  -- (4B) Un bloqueo ya no impide reseñar una estancia confirmada: bloquear no
  -- puede servir para librarse de una reseña ni quita el derecho a escribirla.

  if not private.valid_review_criteria(new.criteria, new.relationship) then
    raise exception 'Criterios no válidos: se esperan %', private.review_criteria_keys(new.relationship)
      using errcode = 'check_violation';
  end if;

  -- Ventana de reseña (las inserciones de sistema, sin JWT, la omiten: seed o
  -- importaciones de estancias antiguas hechas por un admin).
  v_opens := private.review_window_opens_at(v_stay);
  if v_actor is not null and (now() < v_opens or now() >= v_opens + interval '30 days') then
    raise exception 'La ventana para reseñar esta estancia no está abierta' using errcode = 'check_violation';
  end if;

  -- b) Doble ciego
  select exists (
    select 1 from public.reviews r
     where r.stay_id = new.stay_id
       and r.author_id = v_other
       and r.deleted_at is null
       and private.review_counterparty(r, v_stay.host_id) = new.author_id
  ) into v_counterpart_exists;

  new.created_at := now();
  new.deleted_at := null;
  new.deleted_by := null;
  new.deletion_reason := null;
  -- (4B) La etiqueta «Registrada a posteriori» se copia de la estancia y queda fija.
  new.registered_late := coalesce(v_stay.registered_late, false);

  if v_counterpart_exists then
    new.published_at := now();
    -- Publica también lo que la contraparte (y el propio autor) hubiera escrito
    -- dentro de este par en esta estancia.
    update public.reviews r
       set published_at = now()
     where r.stay_id = new.stay_id
       and r.deleted_at is null
       and r.published_at > now()
       and (
         (r.author_id = v_other and private.review_counterparty(r, v_stay.host_id) = new.author_id)
         or (r.author_id = new.author_id and private.review_counterparty(r, v_stay.host_id) = v_other)
       );
  else
    new.published_at := v_opens + interval '14 days';
  end if;

  return new;
end;
$$;

-- La etiqueta tampoco se puede cambiar después (regla c, para cualquier rol).
create or replace function private.reviews_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id <> old.id or new.stay_id <> old.stay_id or new.author_id <> old.author_id
     or new.subject_type <> old.subject_type
     or new.subject_listing_id is distinct from old.subject_listing_id
     or new.subject_user_id is distinct from old.subject_user_id
     or new.relationship <> old.relationship
     or new.created_at <> old.created_at
     or new.registered_late is distinct from old.registered_late then
    raise exception 'Las reseñas no se pueden modificar' using errcode = 'check_violation';
  end if;

  if old.deleted_at is not null then
    raise exception 'Esta reseña ya fue eliminada' using errcode = 'check_violation';
  end if;

  -- Caso 1: borrado con motivo (se vacía el contenido).
  if new.deleted_at is not null then
    if new.body is not null or new.criteria is not null or new.rating is not null then
      raise exception 'Al eliminar una reseña se descarta su contenido' using errcode = 'check_violation';
    end if;
    new.published_at := old.published_at;
    return new;
  end if;

  -- Caso 2: adelantar la publicación (doble ciego). Nunca retrasarla.
  if new.rating is distinct from old.rating
     or new.criteria is distinct from old.criteria
     or new.body is distinct from old.body
     or new.deletion_reason is distinct from old.deletion_reason
     or new.deleted_by is distinct from old.deleted_by then
    raise exception 'Las reseñas no se pueden editar' using errcode = 'check_violation';
  end if;
  if new.published_at > old.published_at then
    raise exception 'No se puede retrasar la publicación de una reseña' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

-- =============================================================================
-- 3 · Estancias con la fecha de fin pasada
-- =============================================================================
-- Terminar la estancia: si no se indica fecha, se usa la de fin prevista cuando
-- ya ha pasado (antes se ponía la de hoy y se perdía la fecha real).
create or replace function public.end_stay(p_stay_id uuid, p_end_date date default null)
returns public.stays
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_today date := private.today_es();
  v_stay public.stays%rowtype;
  v_end date;
begin
  select * into v_stay from public.stays where id = p_stay_id for update;
  if v_stay.id is null or v_actor is null or v_actor not in (v_stay.host_id, v_stay.guest_id) then
    raise exception 'Estancia no encontrada' using errcode = 'no_data_found';
  end if;
  if v_stay.status <> 'active' then
    raise exception 'Solo se puede terminar una estancia activa' using errcode = 'check_violation';
  end if;
  v_end := coalesce(p_end_date, least(v_today, coalesce(v_stay.end_date, v_today)));
  if v_end < v_stay.start_date or v_end > v_today then
    raise exception 'Fecha de fin no válida' using errcode = 'check_violation';
  end if;

  update public.stays
     set status = 'ended', end_date = v_end, ended_at = now()
   where id = p_stay_id
  returning * into v_stay;
  return v_stay;
end;
$$;

-- Crea, si faltan, los avisos «cierra la estancia» de un usuario: estancias
-- activas con la fecha de fin ya pasada en las que es anfitrión o inquilino.
-- Una sola vez por estancia y persona (también si ya lo leyó). No se cierra sola.
create function private.sync_stay_end_notices(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_user is null or not exists (
    select 1 from public.stays s
     where s.status = 'active' and s.end_date < private.today_es()
       and p_user in (s.host_id, s.guest_id)
  ) then
    return;
  end if;
  -- Dos peticiones a la vez (cabecera y pantalla de avisos) no lo duplican.
  perform pg_advisory_xact_lock(hashtextextended('stay_to_close:' || p_user::text, 0));
  insert into public.notifications (user_id, kind, title, body, url)
  select p_user, 'stay_to_close', 'Una estancia ha llegado a su fecha de fin',
         left(format('La estancia en «%s» terminaba el %s y sigue abierta. Si ya ha terminado, ciérrala: quedará como terminada con esa fecha. Si aún no lo has hecho, ya puedes dejar tu reseña.',
                     l.title, to_char(s.end_date, 'DD/MM/YYYY')), 1000),
         '/mis-estancias?cerrar=' || s.id
    from public.stays s
    join public.listings l on l.id = s.listing_id
   where s.status = 'active' and s.end_date < private.today_es()
     and p_user in (s.host_id, s.guest_id)
     and not exists (
       select 1 from public.notifications n
        where n.user_id = p_user and n.kind = 'stay_to_close'
          and n.url = '/mis-estancias?cerrar=' || s.id
     );
end;
$$;
revoke execute on function private.sync_stay_end_notices(uuid) from public, anon, authenticated;

-- Atendido: cuando la estancia deja de estar activa.
create function private.stays_resolve_notifications()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status = 'active' and new.status <> 'active' then
    perform private.resolve_notifications(new.host_id, '/mis-estancias?cerrar=' || new.id, array['stay_to_close']);
    perform private.resolve_notifications(new.guest_id, '/mis-estancias?cerrar=' || new.id, array['stay_to_close']);
  end if;
  return null;
end;
$$;
create trigger stays_resolve_notifications
  after update on public.stays
  for each row execute function private.stays_resolve_notifications();

-- La lista y el contador de «Avisos» ponen antes al día los avisos de estancias
-- (así no dependen de la tarea diaria). Misma firma y mismo resultado que antes.
create or replace function public.my_notifications(p_limit integer default 60)
returns table (
  id uuid, kind text, title text, body text, url text,
  created_at timestamptz, read_at timestamptz, resolved_at timestamptz,
  needs_action boolean, pending boolean
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform private.sync_stay_end_notices((select auth.uid()));
  return query
  select n.id, n.kind, n.title, n.body, n.url, n.created_at, n.read_at, n.resolved_at,
         private.notification_needs_action(n.kind) and n.resolved_at is null,
         n.resolved_at is null and (private.notification_needs_action(n.kind) or n.read_at is null)
    from public.notifications n
   where n.user_id = (select auth.uid())
   order by (n.resolved_at is null and (private.notification_needs_action(n.kind) or n.read_at is null)) desc, n.created_at desc
   limit least(greatest(coalesce(p_limit, 60), 1), 200);
end;
$$;

create or replace function public.my_notification_count()
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform private.sync_stay_end_notices((select auth.uid()));
  return (
    select count(*)::int
      from public.notifications n
     where n.user_id = (select auth.uid())
       and n.resolved_at is null
       and (private.notification_needs_action(n.kind) or n.read_at is null)
  );
end;
$$;

-- =============================================================================
-- 4 · Ocultación cautelar: el autor se entera y ve el estado real
-- =============================================================================
-- Al denunciar una reseña por datos personales queda oculta (ya era así). Ahora
-- se avisa a quien la escribió, sin decirle quién la denunció.
create function private.reports_after_insert_notify()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_author uuid;
begin
  if new.target_review_id is null or new.reason::text <> 'personal_data' then
    return null;
  end if;
  select r.author_id into v_author
    from public.reviews r
   where r.id = new.target_review_id and r.deleted_at is null;
  -- Solo la primera denuncia la oculta: las siguientes no repiten el aviso.
  if v_author is null or v_author = new.reporter_id or exists (
    select 1 from public.reports o
     where o.target_review_id = new.target_review_id and o.reason = 'personal_data'
       and o.status = 'open' and o.id <> new.id
  ) then
    return null;
  end if;
  insert into public.notifications (user_id, kind, title, body, url)
  values (v_author, 'review_hidden', 'Una reseña tuya está oculta mientras la revisamos',
          'Alguien ha avisado de que puede contener datos personales. Queda oculta de forma cautelar hasta que la revise una persona del equipo: si no los contiene, volverá a verse tal como estaba. Si quieres explicarnos algo, escríbenos al canal de reclamaciones indicado en las condiciones de uso.',
          '/mis-resenas?oculta=' || new.target_review_id);
  return null;
end;
$$;
create trigger reports_after_insert_notify
  after insert on public.reports
  for each row execute function private.reports_after_insert_notify();

-- Reseñas mías que ahora mismo están ocultas de forma cautelar.
create function public.my_hidden_reviews()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select r.id
    from public.reviews r
   where r.author_id = (select auth.uid())
     and r.deleted_at is null
     and private.review_is_hidden(r.id);
$$;
revoke execute on function public.my_hidden_reviews() from public, anon;
grant execute on function public.my_hidden_reviews() to authenticated;

-- Decisión de una denuncia: como estaba, y además, si se descarta la que tenía
-- oculta una reseña, se avisa a su autor de que vuelve a verse.
create or replace function private.reports_after_update_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_author uuid;
begin
  if new.status is distinct from old.status and new.status in ('dismissed', 'resolved') then
    perform private.log_moderation(
      case new.status when 'dismissed' then 'report_dismissed' else 'report_resolved' end,
      'report', new.id, new.resolution_note);
    if new.reason::text = 'author_withdrawal' then
      insert into public.notifications (user_id, kind, title, body, url)
      values (new.reporter_id, 'report_decision',
              case new.status when 'dismissed' then 'No hemos retirado tu reseña'
                              else 'Hemos retirado tu reseña' end,
              left(case new.status
                     when 'dismissed' then 'Hemos revisado tu solicitud de retirada y la reseña sigue como estaba.'
                     else 'Habías solicitado su retirada. Queda constancia de que la reseña existió, sin su texto ni su nota.'
                   end || coalesce(' Motivo: ' || new.resolution_note, ''), 1000),
              '/mis-resenas?retirada=' || new.target_review_id);
    else
      insert into public.notifications (user_id, kind, title, body, url)
      values (new.reporter_id, 'report_decision',
              case new.status when 'dismissed' then 'Hemos revisado tu denuncia y no retiramos el contenido'
                              else 'Hemos revisado tu denuncia y hemos actuado' end,
              left(coalesce('Motivo: ' || new.resolution_note, 'Gracias por avisarnos.'), 1000),
              null);
    end if;

    if new.status = 'dismissed' and new.reason::text = 'personal_data' and new.target_review_id is not null
       and not private.review_is_hidden(new.target_review_id) then
      select r.author_id into v_author
        from public.reviews r
       where r.id = new.target_review_id and r.deleted_at is null;
      if v_author is not null and v_author <> new.reporter_id then
        insert into public.notifications (user_id, kind, title, body, url)
        values (v_author, 'review_restored', 'Tu reseña vuelve a verse',
                'La hemos revisado y no la retiramos: ya no está oculta.',
                '/mis-resenas?oculta=' || new.target_review_id);
      end if;
    end if;
  end if;
  return null;
end;
$$;
