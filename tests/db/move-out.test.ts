import { beforeAll, describe, expect, it } from "vitest";

import { createActiveListing, signedContractFor } from "./fixtures";
import { as, createTestDb, createUser, type Db } from "./helpers";

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
});

async function signed() {
  const landlord = await createUser(db, "Marta Casera");
  const tenant = await createUser(db, "Pablo Inquilino");
  const listing = (await createActiveListing(db, landlord)).id;
  await db.query("set session_replication_role = replica");
  const stay = (
    await db.query<{ id: string }>(
      "insert into public.stays (listing_id, host_id, guest_id, start_date, proposed_by) values ($1, $2, $3, '2026-01-01', $2) returning id",
      [listing, landlord, tenant],
    )
  ).rows[0].id;
  await db.query("set session_replication_role = origin");
  await signedContractFor(db, stay);
  const contract = (await db.query<{ id: string }>("select id from public.contracts where stay_id = $1", [stay])).rows[0].id;
  await db.query("set session_replication_role = replica");
  await db.query(`update public.contracts set terms = terms || '{"landlord_name": "Marta Casera", "tenant_name": "Pablo Inquilino", "end_date": "2099-01-01"}' where id = $1`, [contract]);
  await db.query("set session_replication_role = origin");
  return { landlord, tenant, contract };
}

const save = (user: string, id: string, state: string) =>
  as(db, user, (tx) => tx.query("select public.save_move_out($1, private.today_es(), $2)", [id, state]));
const record = async (id: string) =>
  (await db.query<{ document_hash: string; landlord_signed_at: string | null; tenant_signed_at: string | null }>(
    "select document_hash, landlord_signed_at, tenant_signed_at from public.move_out_records where contract_id = $1",
    [id],
  )).rows[0];
const sign = async (user: string, id: string, name: string) => {
  const { document_hash } = await record(id);
  return as(db, user, (tx) => tx.query("select public.sign_move_out($1, $2, $3)", [id, name, document_hash]));
};

describe("acta de salida", () => {
  it("la redactan las partes, cambiarla anula firmas y con las dos queda fija", async () => {
    const c = await signed();
    const stranger = await createUser(db, "Ajena");
    await expect(save(stranger, c.contract, "Todo en buen estado, sin daños.")).rejects.toThrow(/no encontrado/);

    await save(c.tenant, c.contract, "Todo en buen estado, sin daños.");
    await expect(sign(c.tenant, c.contract, "Otro Nombre")).rejects.toThrow(/tal como figura/);
    await sign(c.tenant, c.contract, "pablo inquilino");
    await save(c.landlord, c.contract, "La persiana del dormitorio no baja.");
    expect((await record(c.contract)).tenant_signed_at).toBeNull();

    await sign(c.landlord, c.contract, "Marta Casera");
    await sign(c.tenant, c.contract, "Pablo Inquilino");
    await expect(save(c.tenant, c.contract, "Cambiado después de firmar, no vale.")).rejects.toThrow(/no se puede cambiar/);
    await expect(db.query("update public.move_out_records set dwelling_state = repeat('x', 30) where contract_id = $1", [c.contract])).rejects.toThrow();
    const seen = await as(db, stranger, (tx) => tx.query("select * from public.move_out_records"));
    expect(seen.rows).toHaveLength(0);
  });

  it("avisa una sola vez un mes antes de que termine", async () => {
    const c = await signed();
    await db.query("set session_replication_role = replica");
    await db.query(`update public.contracts set terms = terms || jsonb_build_object('end_date', (private.today_es() + 20)::text) where id = $1`, [c.contract]);
    await db.query("set session_replication_role = origin");
    const run = () => db.query<{ n: number }>("select public.contract_end_notices_run() n");
    expect((await run()).rows[0].n).toBe(1);
    expect((await run()).rows[0].n).toBe(0);
    const n = await db.query("select 1 from public.notifications where kind = 'contract_ending' and url = $1", [`/contratos/${c.contract}/acta`]);
    expect(n.rows).toHaveLength(2);
  });
});
