import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createActiveListing, createWorld, BODY, CRITERIA } from "./fixtures";
import { as, createTestDb, createUser, sysInsert, type Db } from "./helpers";

let db: Db;
let admin: string;
beforeAll(async () => {
  db = await createTestDb();
  admin = await createUser(db, "Marta Admin");
  await db.query("insert into public.admin_users (user_id) values ($1)", [admin]);
});
afterAll(async () => {
  await db.close();
});

const MSG = "Hola, me encaja mucho la habitación. ¿Podría verla esta semana?";
const REASON = "Pedía dinero por adelantado diciendo que estaba en el extranjero.";
const SELF = /Tu cuenta está suspendida/;

const suspend = (user: string, reason = REASON, by = admin) =>
  as(db, by, (tx) => tx.query("select public.admin_suspend_account($1, $2)", [user, reason]));
const lift = (user: string) => as(db, admin, (tx) => tx.query("select public.admin_lift_suspension($1, $2)", [user, "Revisado: era un error"]));
const interest = (guest: string, listing: string) =>
  as(db, guest, async (tx) =>
    (await tx.query<{ id: string }>("insert into public.interests (listing_id, from_user, message) values ($1, $2, $3) returning id", [listing, guest, MSG])).rows[0].id,
  );
const say = (user: string, id: string) =>
  as(db, user, (tx) => tx.query("insert into public.messages (interest_id, sender_id, body) values ($1, $2, 'Hola')", [id, user]));
const visible = (user: string | null, listing: string) =>
  as(db, user, async (tx) => (await tx.query("select 1 from public.listings where id = $1", [listing])).rows.length);
const kinds = async (user: string) =>
  (await db.query<{ kind: string }>("select kind from public.notifications where user_id = $1", [user])).rows.map((r) => r.kind);

async function pair() {
  const host = await createUser(db, "Ana Casera");
  const guest = await createUser(db, "Bruno Inquilino");
  const listing = (await createActiveListing(db, host)).id;
  return { host, guest, listing };
}

describe("suspensión de cuentas", () => {
  it("solo un admin suspende, con motivo, y queda constancia", async () => {
    const { host, guest } = await pair();
    await expect(suspend(host, REASON, guest)).rejects.toThrow(/Solo administradores/);
    await expect(suspend(host, "corto")).rejects.toThrow(/motivo/);
    await expect(suspend(admin)).rejects.toThrow(/administrador/);
    await suspend(host);
    await expect(suspend(host)).rejects.toThrow(/ya está suspendida/);
    expect(await kinds(host)).toContain("account_suspended");
    const log = await db.query("select 1 from public.moderation_log where target_id = $1 and action = 'account_suspended'", [host]);
    expect(log.rows).toHaveLength(1);
    // El motivo solo lo ven la persona y los admins.
    const seen = (user: string) => as(db, user, async (tx) => (await tx.query("select reason from public.account_suspensions where user_id = $1", [host])).rows.length);
    expect(await seen(host)).toBe(1);
    expect(await seen(admin)).toBe(1);
    expect(await seen(guest)).toBe(0);
    await expect(as(db, host, (tx) => tx.query("update public.account_suspensions set lifted_at = now()"))).rejects.toThrow(/permission denied/);
  });

  it("sus anuncios dejan de verse, no puede publicar ni reactivar, pero sí pausar", async () => {
    const { host, guest, listing } = await pair();
    await suspend(host);
    expect(await visible(guest, listing)).toBe(0);
    expect(await visible(null, listing)).toBe(0);
    expect(await visible(host, listing)).toBe(1);
    await expect(
      as(db, host, (tx) => tx.query("insert into public.listings (owner_id, kind) values ($1, 'room')", [host])),
    ).rejects.toThrow(SELF);
    await as(db, host, (tx) => tx.query("update public.listings set status = 'paused' where id = $1", [listing]));
    await expect(
      as(db, host, (tx) => tx.query("update public.listings set status = 'active' where id = $1", [listing])),
    ).rejects.toThrow(SELF);
    await lift(host);
    await as(db, host, (tx) => tx.query("update public.listings set status = 'active' where id = $1", [listing]));
    expect(await visible(guest, listing)).toBe(1);
    expect(await kinds(host)).toContain("account_restored");
  });

  it("nadie puede hacer nada nuevo con ella, y a la otra parte se le avisa", async () => {
    const { host, guest, listing } = await pair();
    const id = await interest(guest, listing);
    await suspend(host);
    expect(await kinds(guest)).toContain("counterpart_suspended");
    await expect(say(host, id)).rejects.toThrow(SELF);
    await expect(say(guest, id)).rejects.toThrow(/conversación está cerrada/);
    const closed = await as(db, guest, async (tx) => (await tx.query<{ c: boolean }>("select public.conversation_closed($1) as c", [id])).rows[0].c);
    expect(closed).toBe(true);
    await expect(
      as(db, host, (tx) => tx.query("update public.interests set status = 'accepted' where id = $1", [id])),
    ).rejects.toThrow(SELF);
    const other = await createUser(db, "Carla Nueva");
    await expect(interest(other, listing)).rejects.toThrow(/no está activo|no existe/);
  });

  it("no puede mostrar interés, proponer estancias ni reseñar", async () => {
    const w = await createWorld(db);
    await suspend(w.guest);
    const host2 = await createUser(db, "Otra Casera");
    const l2 = (await createActiveListing(db, host2)).id;
    await expect(interest(w.guest, l2)).rejects.toThrow(SELF);
    await expect(
      as(db, w.guest, (tx) =>
        tx.query(
          "insert into public.reviews (stay_id, author_id, subject_type, subject_user_id, rating, criteria, body) values ($1, $2, 'user', $3, 5, $4, $5)",
          [w.stay, w.guest, w.host, JSON.stringify(CRITERIA.tenant_to_landlord), BODY],
        ),
      ),
    ).rejects.toThrow(SELF);
    // La otra parte sí puede reseñarle: la suspensión no borra su historial.
    await as(db, w.host, (tx) =>
      tx.query(
        "insert into public.reviews (stay_id, author_id, subject_type, subject_user_id, rating, criteria, body) values ($1, $2, 'user', $3, 2, $4, $5)",
        [w.stay, w.host, w.guest, JSON.stringify(CRITERIA.landlord_to_tenant), BODY],
      ),
    );
    await expect(
      as(db, w.host, (tx) =>
        tx.query("insert into public.stays (listing_id, host_id, guest_id, start_date) values ($1, $2, $3, current_date + 40)", [w.listing, w.host, w.guest]),
      ),
    ).rejects.toThrow(/no está disponible/);
  });

  it("borrar la cuenta funciona estando suspendida", async () => {
    const { host, guest, listing } = await pair();
    await sysInsert(db, "insert into public.stays (listing_id, host_id, guest_id, start_date) values ($1, $2, $3, current_date) returning id", [listing, host, guest]);
    await suspend(host);
    await as(db, host, (tx) => tx.query("select public.delete_my_account('BORRAR')"));
    const p = await db.query<{ deleted_at: string | null }>("select deleted_at from public.profiles where id = $1", [host]);
    expect(p.rows[0].deleted_at).not.toBeNull();
  });

  it("volver con el mismo email no la quita", async () => {
    const user = await createUser(db, "Fran Repite");
    const email = (await db.query<{ email: string }>("select email from auth.users where id = $1", [user])).rows[0].email;
    await suspend(user);
    await db.query("delete from auth.users where id = $1", [user]);
    const again = await sysInsert<{ id: string }>(
      db,
      `insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, created_at, updated_at)
       values (gen_random_uuid(), $1, now(), '{"display_name":"Fran"}'::jsonb, now(), now()) returning id`,
      [email.toUpperCase()],
    );
    const s = await db.query("select 1 from public.account_suspensions where user_id = $1 and lifted_at is null", [again.id]);
    expect(s.rows).toHaveLength(1);
  });
});
