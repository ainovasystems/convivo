import { beforeAll, describe, expect, it } from "vitest";

import { as, createTestDb, createUser, type Db } from "./helpers";

const TOKEN = "ExponentPushToken[abcdefghij1234567890]";

describe("móviles para los avisos", () => {
  let db: Db;
  let ana: string;
  let luis: string;

  beforeAll(async () => {
    db = await createTestDb();
    ana = await createUser(db, "Ana");
    luis = await createUser(db, "Luis");
  });

  const register = (user: string | null, token = TOKEN) =>
    as(db, user, (tx) => tx.query("select public.register_push_device($1, 'android')", [token]));
  const owners = async () =>
    (await db.query<{ user_id: string }>("select user_id from public.push_devices where token = $1", [TOKEN])).rows.map((r) => r.user_id);

  it("cada persona solo ve sus móviles y nadie escribe en la tabla directamente", async () => {
    await register(ana);
    const seen = await as(db, luis, (tx) => tx.query("select * from public.push_devices"));
    expect(seen.rows).toHaveLength(0);
    await expect(
      as(db, luis, (tx) => tx.query("insert into public.push_devices (token, user_id, platform) values ($1, $2, 'ios')", [TOKEN, luis])),
    ).rejects.toThrow();
  });

  it("sin sesión no se puede dar de alta, pero sí de baja conociendo el identificador", async () => {
    await expect(register(null)).rejects.toThrow();
    await register(ana);
    await as(db, null, (tx) => tx.query("select public.unregister_push_device($1)", [TOKEN]));
    expect(await owners()).toEqual([]);
  });

  it("al entrar otra persona en el mismo móvil, los avisos pasan a ser suyos", async () => {
    await register(ana);
    await register(luis);
    expect(await owners()).toEqual([luis]);
  });

  it("rechaza identificadores con otra forma y guarda como mucho 10 por persona", async () => {
    await expect(register(ana, "cualquier cosa")).rejects.toThrow(/push_devices_token_format/);
    for (let i = 0; i < 12; i++) await register(ana, `ExponentPushToken[movil-numero-${i}-xxxxx]`);
    const { rows } = await db.query("select 1 from public.push_devices where user_id = $1", [ana]);
    expect(rows).toHaveLength(10);
  });

  it("se borran con la cuenta", async () => {
    await register(luis);
    await db.query("delete from auth.users where id = $1", [luis]);
    expect(await owners()).toEqual([]);
  });
});
