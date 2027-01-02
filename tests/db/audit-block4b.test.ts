import { createHash } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { CRITERIA, createActiveListing, createWorld, visibleReviewIds, writeReview, PARTIES_TEXT, addContractParties } from "./fixtures";
import { as, createTestDb, createUser, type Db } from "./helpers";

// Arreglos de la auditoría 4B: bloquear en el chat, fechas pasadas, estancias
// que acabaron y aviso al autor de una ocultación cautelar.
let db: Db;
beforeAll(async () => {
  db = await createTestDb();
});
afterAll(async () => {
  await db.close();
});

const MSG = "Hola, me encaja mucho la habitación. ¿Podría verla esta semana?";
const TEXT = "CONTRATO DE ARRENDAMIENTO DE HABITACIÓN\n\n" + PARTIES_TEXT + "Cláusula de prueba con texto suficiente. ".repeat(20);
const sha = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");

async function conversation(accepted = true) {
  const host = await createUser(db, "Ana Casera");
  const guest = await createUser(db, "Bruno Inquilino");
  const listing = (await createActiveListing(db, host)).id;
  const interest = await as(db, guest, async (tx) =>
    (await tx.query<{ id: string }>("insert into public.interests (listing_id, from_user, message) values ($1, $2, $3) returning id", [listing, guest, MSG])).rows[0].id,
  );
  if (accepted) await as(db, host, (tx) => tx.query("update public.interests set status = 'accepted' where id = $1", [interest]));
  // Estas pruebas cuentan otros avisos, no los del interés.
  await db.query("delete from public.notifications where kind in ('interest_received', 'interest_accepted') and user_id in ($1, $2)", [host, guest]);
  return { host, guest, listing, interest };
}
type World = Awaited<ReturnType<typeof conversation>>;

const send = (user: string, interest: string, body = "Hola, ¿sigue disponible?") =>
  as(db, user, (tx) => tx.query("insert into public.messages (interest_id, sender_id, body) values ($1, $2, $3)", [interest, user, body]));
const block = (blocker: string, blocked: string) =>
  as(db, blocker, (tx) => tx.query("insert into public.blocks (blocker_id, blocked_id) values ($1, $2)", [blocker, blocked]));
const unblock = (blocker: string, blocked: string) =>
  as(db, blocker, (tx) => tx.query("delete from public.blocks where blocker_id = $1 and blocked_id = $2", [blocker, blocked]));
const closed = (user: string | null, interest: string) =>
  as(db, user, async (tx) => (await tx.query<{ c: boolean }>("select public.conversation_closed($1) as c", [interest])).rows[0].c);

/** Propone una estancia desde la conversación; fechas relativas a hoy (en días). */
// Fechas contadas desde «hoy en España», como la BD (private.today_es()): con current_date (UTC)
// la prueba fallaba entre la medianoche española y la de UTC.
const propose = (by: string, w: World, start: number, end: number | null = null) =>
  as(db, by, async (tx) =>
    (await tx.query<{ id: string; registered_late: boolean }>(
      `insert into public.stays (listing_id, interest_id, host_id, guest_id, start_date, end_date)
       values ($1, $2, $3, $4, (now() at time zone 'Europe/Madrid')::date + $5::int,
         case when $6::int is null then null else (now() at time zone 'Europe/Madrid')::date + $6::int end)
       returning id, registered_late`,
      [w.listing, w.interest, w.host, w.guest, start, end],
    )).rows[0],
  );
const confirm = (user: string, stay: string) => as(db, user, (tx) => tx.query("select public.confirm_stay($1)", [stay]));
const reviewWindow = (user: string, stay: string) =>
  as(db, user, async (tx) => (await tx.query<{ opens_at: Date; is_open: boolean }>("select * from public.get_review_window($1)", [stay])).rows[0]);
const stayRow = async (id: string) =>
  (await db.query<{ status: string; registered_late: boolean; activated_at: Date; end_date: string | Date | null }>("select * from public.stays where id = $1", [id])).rows[0];

type Notice = { id: string; kind: string; title: string; body: string | null; url: string | null; needs_action: boolean; pending: boolean };
const notices = (user: string) => as(db, user, async (tx) => (await tx.query<Notice>("select * from public.my_notifications()")).rows);
const count = (user: string) => as(db, user, async (tx) => (await tx.query<{ n: number }>("select public.my_notification_count() as n")).rows[0].n);

const DAY = 24 * 3600 * 1000;

describe("bloquear en el chat (menor 17)", () => {
  it("quien está bloqueado ve la conversación cerrada, sin que se le diga que hay un bloqueo", async () => {
    const w = await conversation();
    await send(w.host, w.interest);
    expect(await closed(w.host, w.interest)).toBe(false);

    await block(w.guest, w.host);
    expect(await closed(w.guest, w.interest)).toBe(true);
    expect(await closed(w.host, w.interest)).toBe(true);
    // Mismo mensaje que cualquier conversación cerrada, en las dos direcciones.
    await expect(send(w.host, w.interest)).rejects.toThrow(/^Esta conversación está cerrada$/);
    await expect(send(w.guest, w.interest)).rejects.toThrow(/^Esta conversación está cerrada$/);

    // La persona bloqueada no puede ver el bloqueo; quien bloquea sí ve los suyos.
    const seenByBlocked = await as(db, w.host, (tx) => tx.query("select 1 from public.blocks"));
    expect(seenByBlocked.rows).toHaveLength(0);
    const seenByBlocker = await as(db, w.guest, (tx) => tx.query("select 1 from public.blocks where blocked_id = $1", [w.host]));
    expect(seenByBlocker.rows).toHaveLength(1);
    // No se crea ningún aviso para nadie.
    expect(await count(w.host)).toBe(0);
  });

  it("tampoco puede escribirte sobre tus otros anuncios, y el motivo no menciona el bloqueo", async () => {
    const w = await conversation();
    const other = (await createActiveListing(db, w.host)).id;
    await block(w.host, w.guest);
    await expect(
      as(db, w.guest, (tx) => tx.query("insert into public.interests (listing_id, from_user, message) values ($1, $2, $3)", [other, w.guest, MSG])),
    ).rejects.toThrow(/^Ahora mismo no puedes escribir sobre este anuncio$/);
  });

  it("deshacer el bloqueo vuelve a abrir la conversación", async () => {
    const w = await conversation();
    await block(w.host, w.guest);
    await expect(send(w.guest, w.interest)).rejects.toThrow(/cerrada/);
    await unblock(w.host, w.guest);
    expect(await closed(w.guest, w.interest)).toBe(false);
    await send(w.guest, w.interest);
    // Nadie puede quitar un bloqueo ajeno.
    await block(w.host, w.guest);
    await unblock(w.guest, w.host);
    await as(db, w.guest, (tx) => tx.query("delete from public.blocks where blocked_id = $1", [w.guest]));
    expect(await closed(w.guest, w.interest)).toBe(true);
  });

  it("conversation_closed solo responde a quien participa", async () => {
    const w = await conversation();
    const stranger = await createUser(db, "Eva Extraña");
    await block(w.host, w.guest);
    expect(await closed(stranger, w.interest)).toBe(false);
    await expect(closed(null, w.interest)).rejects.toThrow(/permission denied/);
  });

  it("no toca lo que ya existe: el contrato firmado, la estancia y las reseñas siguen igual", async () => {
    const w = await createWorld(db, { windowOpenedDaysAgo: 3 });
    await block(w.host, w.guest);
    // La estancia confirmada sigue ahí y los dos pueden reseñarse.
    const a = await writeReview(db, { stay: w.stay, author: w.guest, subjectUser: w.host, criteria: CRITERIA.tenant_to_landlord });
    const b = await writeReview(db, { stay: w.stay, author: w.host, subjectUser: w.guest, criteria: CRITERIA.landlord_to_tenant });
    expect((await visibleReviewIds(db, null, w.stay)).sort()).toEqual([a.id, b.id].sort());
    expect((await stayRow(w.stay)).status).toBe("ended");
  });

  it("una estancia nueva o una firma pendiente sí quedan paradas mientras dure el bloqueo", async () => {
    const w = await conversation();
    const stay = await propose(w.guest, w, 5);
    await block(w.host, w.guest);
    await expect(confirm(w.host, stay.id)).rejects.toThrow(/No es posible confirmar/);
    await unblock(w.host, w.guest);
    await confirm(w.host, stay.id);
    expect((await stayRow(stay.id)).status).toBe("active");
  });

  it("denunciar a la otra persona desde el chat crea una denuncia interna que ve moderación", async () => {
    const w = await conversation();
    await as(db, w.guest, (tx) =>
      tx.query("insert into public.reports (reporter_id, target_user_id, reason, details) values ($1, $2, 'fraud', $3)", [
        w.guest,
        w.host,
        "Me pide una transferencia antes de ver el piso.",
      ]),
    );
    const own = await as(db, w.guest, (tx) => tx.query<{ status: string }>("select status from public.reports where target_user_id = $1", [w.host]));
    expect(own.rows).toEqual([{ status: "open" }]);
    // La persona denunciada no la ve.
    const theirs = await as(db, w.host, (tx) => tx.query("select 1 from public.reports"));
    expect(theirs.rows).toHaveLength(0);
    // Nadie se denuncia a sí mismo ni en nombre de otro.
    await expect(
      as(db, w.guest, (tx) => tx.query("insert into public.reports (reporter_id, target_user_id, reason) values ($1, $1, 'fraud')", [w.guest])),
    ).rejects.toThrow(/reports_not_self/);
    await expect(
      as(db, w.guest, (tx) => tx.query("insert into public.reports (reporter_id, target_user_id, reason) values ($1, $2, 'fraud')", [w.host, w.guest])),
    ).rejects.toThrow(/row-level security/);
  });
});

describe("estancias y contratos con fechas pasadas (dudas 2 y 3)", () => {
  it("una estancia que empieza hoy o más adelante no es «a posteriori»", async () => {
    const w = await conversation();
    expect((await propose(w.guest, w, 0)).registered_late).toBe(false);
    const w2 = await conversation();
    expect((await propose(w2.host, w2, 10)).registered_late).toBe(false);
  });

  it("con todo el periodo pasado: las reseñas no se abren el mismo día, sino a los 7 días del registro", async () => {
    const w = await conversation();
    const stay = await propose(w.guest, w, -120, -30);
    expect(stay.registered_late).toBe(true);
    await confirm(w.host, stay.id);
    const s = await stayRow(stay.id);
    expect(s.status).toBe("active");

    const win = await reviewWindow(w.guest, stay.id);
    expect(win.is_open).toBe(false);
    expect(win.opens_at.getTime() - s.activated_at.getTime()).toBe(7 * DAY);
    await expect(
      writeReview(db, { stay: stay.id, author: w.guest, subjectUser: w.host, criteria: CRITERIA.tenant_to_landlord }),
    ).rejects.toThrow(/ventana/);

    // Pasados 7 días desde el registro, se abre y la reseña lleva la etiqueta.
    await db.query("update public.stays set activated_at = now() - interval '7 days 1 hour' where id = $1", [stay.id]);
    expect((await reviewWindow(w.guest, stay.id)).is_open).toBe(true);
    const r = await writeReview(db, { stay: stay.id, author: w.guest, subjectUser: w.host, criteria: CRITERIA.tenant_to_landlord });
    const row = await db.query<{ registered_late: boolean }>("select registered_late from public.reviews where id = $1", [r.id]);
    expect(row.rows[0].registered_late).toBe(true);
  });

  it("empezada hace más de 30 días y sin fecha de fin: también espera 7 días", async () => {
    const w = await conversation();
    const stay = await propose(w.host, w, -60);
    await confirm(w.guest, stay.id);
    const s = await stayRow(stay.id);
    const win = await reviewWindow(w.host, stay.id);
    expect(win.is_open).toBe(false);
    expect(win.opens_at.getTime() - s.activated_at.getTime()).toBe(7 * DAY);
  });

  it("la etiqueta no la decide quien la registra ni se puede cambiar después", async () => {
    const w = await conversation();
    // El cliente ni siquiera puede enviar la columna: la pone la base de datos.
    await expect(
      as(db, w.guest, (tx) =>
        tx.query(
          `insert into public.stays (listing_id, interest_id, host_id, guest_id, start_date, registered_late)
           values ($1, $2, $3, $4, current_date - 90, false)`,
          [w.listing, w.interest, w.host, w.guest],
        ),
      ),
    ).rejects.toThrow(/permission denied/);
    const stay = await propose(w.guest, w, -90);
    expect(stay.registered_late).toBe(true);
    await expect(
      as(db, w.guest, (tx) => tx.query("update public.stays set registered_late = false where id = $1", [stay.id])),
    ).rejects.toThrow(/permission denied/);

    await confirm(w.host, stay.id);
    await db.query("update public.stays set activated_at = now() - interval '8 days' where id = $1", [stay.id]);
    const r = await writeReview(db, { stay: stay.id, author: w.guest, subjectUser: w.host, criteria: CRITERIA.tenant_to_landlord });
    // Inmutable para cualquier rol, también service_role.
    await expect(db.query("update public.reviews set registered_late = false where id = $1", [r.id])).rejects.toThrow(/no se pueden modificar/);
  });

  it("las reseñas de una estancia normal no llevan la etiqueta", async () => {
    const w = await createWorld(db, { windowOpenedDaysAgo: 3 });
    const r = await writeReview(db, { stay: w.stay, author: w.guest, subjectUser: w.host, criteria: CRITERIA.tenant_to_landlord });
    const row = await db.query<{ registered_late: boolean }>("select registered_late from public.reviews where id = $1", [r.id]);
    expect(row.rows[0].registered_late).toBe(false);
  });

  async function signedContract(terms: Record<string, unknown>, sentDaysAgo = 0) {
    const w = await conversation();
    const full = { landlord_name: "Ana Casera López", tenant_name: "Bruno Inquilino Pérez", address: "Rúa da Raíña 12, 27001 Lugo", monthly_rent: 320, deposit: 320, payment_day: 5, ...terms };
    const id = await as(db, w.host, async (tx) =>
      (await tx.query<{ id: string }>(
        "insert into public.contracts (listing_id, interest_id, landlord_id, tenant_id, kind, template_version, terms) values ($1, $2, $3, $4, 'room_habitual', 'v1', $5) returning id",
        [w.listing, w.interest, w.host, w.guest, JSON.stringify(full)],
      )).rows[0].id,
    );
    await addContractParties(db, id);
    await as(db, w.host, (tx) => tx.query("select public.send_contract($1, $2)", [id, TEXT]));
    if (sentDaysAgo) {
      // Simula que el casero lo envió hace unos días (solo el sistema puede tocar esa fecha).
      await db.transaction(async (tx) => {
        await tx.query("select set_config('convivo.contract_rpc', 'on', true)");
        await tx.query("update public.contracts set sent_at = now() - make_interval(days => $2::int) where id = $1", [id, sentDaysAgo]);
      });
    }
    await as(db, w.host, (tx) => tx.query("select public.sign_contract($1, $2, $3)", [id, "Ana Casera López", sha(TEXT)]));
    await as(db, w.guest, (tx) => tx.query("select public.sign_contract($1, $2, $3)", [id, "Bruno Inquilino Pérez", sha(TEXT)]));
    const stayId = (await db.query<{ stay_id: string }>("select stay_id from public.contracts where id = $1", [id])).rows[0].stay_id;
    return { ...w, contract: id, stay: stayId };
  }
  const iso = (offsetDays: number) => new Date(Date.now() + offsetDays * DAY).toISOString().slice(0, 10);

  it("contrato con fechas totalmente pasadas: estancia «a posteriori» y reseñas a los 7 días de firmarlo", async () => {
    const c = await signedContract({ start_date: iso(-120), end_date: iso(-40) });
    const s = await stayRow(c.stay);
    expect(s).toMatchObject({ status: "active", registered_late: true });
    const win = await reviewWindow(c.guest, c.stay);
    expect(win.is_open).toBe(false);
    expect(win.opens_at.getTime() - s.activated_at.getTime()).toBe(7 * DAY);
  });

  it("contrato con fechas futuras: estancia normal", async () => {
    const c = await signedContract({ start_date: iso(20), end_date: iso(300) });
    expect((await stayRow(c.stay)).registered_late).toBe(false);
  });

  it("firmar unos días después de la entrada no la convierte en «a posteriori»: cuenta el día en que se envió", async () => {
    const c = await signedContract({ start_date: iso(-2), end_date: iso(300) }, 5);
    expect((await stayRow(c.stay)).registered_late).toBe(false);
  });
});

describe("estancias con la fecha de fin pasada (menor 18)", () => {
  /** Estancia activa, registrada en su día, cuya fecha de fin fue hace `endedDaysAgo` días. */
  async function overdue(endedDaysAgo = 4) {
    const w = await conversation();
    const stay = (
      await db.query<{ id: string }>(
        `insert into public.stays (listing_id, interest_id, host_id, guest_id, start_date, end_date, status,
           host_confirmed_at, guest_confirmed_at, activated_at)
         values ($1, $2, $3, $4, current_date - 200, current_date - $5::int, 'active',
           now() - interval '200 days', now() - interval '200 days', now() - interval '200 days')
         returning id`,
        [w.listing, w.interest, w.host, w.guest, endedDaysAgo],
      )
    ).rows[0].id;
    return { ...w, stay };
  }

  it("no se cierra sola: aparece un aviso en «Te toca» para las dos partes, una sola vez", async () => {
    const w = await overdue();
    expect((await stayRow(w.stay)).status).toBe("active");
    expect(await count(w.guest)).toBe(1);
    expect(await count(w.guest)).toBe(1);
    const [n] = await notices(w.guest);
    expect(n).toMatchObject({ kind: "stay_to_close", url: `/mis-estancias?cerrar=${w.stay}`, needs_action: true, pending: true });
    expect(n.body).toContain("Habitación luminosa en el centro");
    expect((await notices(w.host)).filter((x) => x.kind === "stay_to_close")).toHaveLength(1);
    expect((await notices(w.guest)).filter((x) => x.kind === "stay_to_close")).toHaveLength(1);

    // Leerlo no lo da por atendido ni lo vuelve a crear.
    await as(db, w.guest, (tx) => tx.query("update public.notifications set read_at = now() where id = $1", [n.id]));
    expect(await count(w.guest)).toBe(1);
    expect((await stayRow(w.stay)).status).toBe("active");
  });

  it("al cerrarla queda terminada con su fecha de fin prevista y el aviso se da por atendido", async () => {
    const w = await overdue(4);
    await count(w.host);
    await count(w.guest);
    const before = await stayRow(w.stay);
    await as(db, w.host, (tx) => tx.query("select public.end_stay($1)", [w.stay]));
    const after = await stayRow(w.stay);
    expect(after.status).toBe("ended");
    expect(String(after.end_date)).toBe(String(before.end_date));
    expect(await count(w.host)).toBe(0);
    expect(await count(w.guest)).toBe(0);
    expect((await notices(w.guest))[0]).toMatchObject({ kind: "stay_to_close", pending: false });
  });

  it("una estancia activa sin fecha de fin, o que aún no ha llegado a ella, no genera aviso", async () => {
    const w = await conversation();
    const stay = await propose(w.guest, w, 0, 30);
    await confirm(w.host, stay.id);
    expect(await count(w.guest)).toBe(0);
    // Terminarla antes de tiempo sigue poniendo la fecha de hoy.
    await as(db, w.guest, (tx) => tx.query("select public.end_stay($1)", [stay.id]));
    const today = (await db.query<{ d: string }>("select private.today_es()::text as d")).rows[0].d;
    const ended = await db.query<{ d: string }>("select end_date::text as d from public.stays where id = $1", [stay.id]);
    expect(ended.rows[0].d).toBe(today);
  });

  it("los avisos de estancia no se crean para terceros ni para anónimos", async () => {
    const w = await overdue();
    const stranger = await createUser(db, "Eva Extraña");
    expect(await count(stranger)).toBe(0);
    await expect(count(null as unknown as string)).rejects.toThrow(/permission denied/);
    await expect(as(db, w.guest, (tx) => tx.query("select private.sync_stay_end_notices($1)", [w.host]))).rejects.toThrow(/permission denied/);
  });
});

describe("ocultación cautelar: el autor se entera (duda 5)", () => {
  async function published() {
    const w = await createWorld(db, { windowOpenedDaysAgo: 3 });
    const onHost = await writeReview(db, { stay: w.stay, author: w.guest, subjectUser: w.host, criteria: CRITERIA.tenant_to_landlord });
    await writeReview(db, { stay: w.stay, author: w.host, subjectUser: w.guest, criteria: CRITERIA.landlord_to_tenant });
    return { w, onHost };
  }
  const report = (user: string, reviewId: string, reason: string) =>
    as(db, user, (tx) =>
      tx.query("insert into public.reports (reporter_id, target_review_id, reason) values ($1, $2, $3::public.report_reason)", [user, reviewId, reason]),
    );
  const hidden = (user: string) => as(db, user, async (tx) => (await tx.query<{ id: string }>("select public.my_hidden_reviews() as id")).rows.map((r) => r.id));

  it("al ocultarla, el autor recibe un aviso con el motivo y la vía para responder, y ve su estado real", async () => {
    const { w, onHost } = await published();
    expect(await hidden(w.guest)).toEqual([]);
    await report(w.host, onHost.id, "personal_data");

    const mine = (await notices(w.guest)).filter((n) => n.kind === "review_hidden");
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ url: `/mis-resenas?oculta=${onHost.id}`, needs_action: false, pending: true });
    expect(mine[0].body).toMatch(/datos personales/);
    expect(mine[0].body).toMatch(/canal de reclamaciones/);
    // No dice quién la denunció.
    expect(`${mine[0].title} ${mine[0].body}`).not.toContain("Ana Host");
    expect(await hidden(w.guest)).toEqual([onHost.id]);
    // Solo las mías: la persona reseñada no obtiene nada.
    expect(await hidden(w.host)).toEqual([]);
    await expect(hidden(null as unknown as string)).rejects.toThrow(/permission denied/);
  });

  it("una segunda denuncia no repite el aviso, y otros motivos no avisan (no ocultan nada)", async () => {
    const { w, onHost } = await published();
    await report(w.stranger, onHost.id, "offensive");
    expect((await notices(w.guest)).filter((n) => n.kind === "review_hidden")).toHaveLength(0);
    await report(w.host, onHost.id, "personal_data");
    await report(w.flatmate, onHost.id, "personal_data");
    expect((await notices(w.guest)).filter((n) => n.kind === "review_hidden")).toHaveLength(1);
  });

  it("si moderación descarta la denuncia, la reseña vuelve a verse y el autor recibe el aviso", async () => {
    const { w, onHost } = await published();
    const admin = await createUser(db, "Admin");
    await db.query("insert into public.admin_users (user_id) values ($1)", [admin]);
    await report(w.host, onHost.id, "personal_data");
    await as(db, admin, (tx) =>
      tx.query(
        "update public.reports set status = 'dismissed', resolved_by = $1, resolved_at = now(), resolution_note = 'No contiene datos personales' where target_review_id = $2",
        [admin, onHost.id],
      ),
    );
    expect(await hidden(w.guest)).toEqual([]);
    const kinds = (await notices(w.guest)).map((n) => n.kind);
    expect(kinds).toContain("review_restored");
  });
});
