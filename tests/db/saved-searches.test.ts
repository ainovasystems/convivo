import { beforeAll, describe, expect, it } from "vitest";

import { createActiveListing } from "./fixtures";
import { as, createTestDb, createUser, type Db } from "./helpers";

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
});

const save = (user: string, filters: object, owner = user) =>
  as(db, user, (tx) => tx.query("insert into public.saved_searches (user_id, filters) values ($1, $2)", [owner, JSON.stringify(filters)]));
const notices = async (user: string) =>
  (await db.query<{ url: string }>("select url from public.notifications where user_id = $1 and kind = 'saved_search_match'", [user])).rows;

describe("alertas de anuncios", () => {
  it("avisa una sola vez a quien busca algo que encaja, y no al que publica ni a quien no encaja", async () => {
    const owner = await createUser(db, "Casera");
    const match = await createUser(db, "Encaja");
    const other = await createUser(db, "No encaja");
    const blocked = await createUser(db, "Bloqueada");
    await save(match, { tipo: "room" });
    await save(match, { precio_max: "100000" });
    await save(other, { tipo: "flat" });
    await save(owner, { tipo: "room" });
    await save(blocked, { tipo: "room" });
    await db.query("insert into public.blocks (blocker_id, blocked_id) values ($1, $2)", [owner, blocked]);
    const { id } = await createActiveListing(db, owner);
    expect(await notices(match)).toEqual([{ url: `/anuncios/${id}` }]);
    for (const u of [other, owner, blocked]) expect(await notices(u)).toHaveLength(0);
    await db.query("update public.listings set status = 'paused' where id = $1", [id]);
    await db.query("update public.listings set status = 'active' where id = $1", [id]);
    expect(await notices(match)).toHaveLength(1);
  });

  it("no pasa de 5 avisos al día", async () => {
    const user = await createUser(db, "Muchos");
    await save(user, { tipo: "room" });
    for (let i = 0; i < 7; i++) await createActiveListing(db, await createUser(db, "Otra casera"));
    expect(await notices(user)).toHaveLength(5);
  });

  it("cada cual solo ve y toca las suyas, con filtros válidos y como mucho 10", async () => {
    const a = await createUser(db, "Ana");
    const b = await createUser(db, "Bea");
    await save(a, { tipo: "room" });
    await expect(save(b, { tipo: "room" }, a)).rejects.toThrow(/row-level security/);
    await expect(save(a, { precio_max: "mucho" })).rejects.toThrow(/check/);
    await expect(save(a, { colado: "x" })).rejects.toThrow(/check/);
    expect((await as(db, b, (tx) => tx.query("select * from public.saved_searches"))).rows).toHaveLength(0);
    await expect(as(db, a, (tx) => tx.query("select * from public.saved_search_matches"))).rejects.toThrow(/permission denied/);
    for (let i = 0; i < 9; i++) await save(a, { precio_max: String(i + 1) });
    await expect(save(a, { precio_max: "500" })).rejects.toThrow(/10 búsquedas/);
  });
});
