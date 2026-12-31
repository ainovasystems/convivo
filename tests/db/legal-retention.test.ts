import { beforeAll, describe, expect, it } from "vitest";

import { as, createTestDb, createUser, type Db } from "./helpers";

describe("retención y aceptación de condiciones", () => {
  let db: Db;
  beforeAll(async () => {
    db = await createTestDb();
  }, 60_000);

  async function register(version: string) {
    const { rows } = await db.query<{ id: string }>(
      `insert into auth.users (id, email, raw_user_meta_data, created_at, updated_at)
       values (gen_random_uuid(), $1, jsonb_build_object('display_name', 'Ana', 'terms_version', $2::text, 'terms_accepted_at', '2000-01-01'), now(), now())
       returning id`,
      [`t${Math.random().toString(36).slice(2)}@example.com`, version],
    );
    return rows[0].id;
  }

  it("guarda la versión aceptada con la fecha de la base de datos y el usuario no puede tocarla", async () => {
    const id = await register("v1");
    const own = await as(db, id, (tx) => tx.query<{ version: string; reciente: boolean }>(
      "select version, accepted_at > now() - interval '1 minute' as reciente from public.terms_acceptances",
    ));
    expect(own.rows).toEqual([{ version: "v1", reciente: true }]);
    await expect(as(db, id, (tx) => tx.query("update public.terms_acceptances set version = 'v2'"))).rejects.toThrow(/permission/);
    await expect(as(db, id, (tx) => tx.query("delete from public.terms_acceptances"))).rejects.toThrow(/permission/);
    const other = await createUser(db, "Otra");
    const seen = await as(db, other, (tx) => tx.query("select * from public.terms_acceptances"));
    expect(seen.rows).toHaveLength(0);
  });

  it("la tarea diaria borra las huellas caducadas de cuentas borradas y deja las vigentes", async () => {
    const old = await register("v1");
    const recent = await register("v1");
    await db.query("delete from auth.users where id in ($1, $2)", [old, recent]);
    await db.query("update private.deleted_account_traces set expires_at = now() - interval '1 day' where profile_id = $1", [old]);
    await db.query("select public.contracts_purge_run()");
    const { rows } = await db.query<{ profile_id: string }>("select profile_id from private.deleted_account_traces");
    expect(rows.map((r) => r.profile_id)).toEqual([recent]);
  });
});
