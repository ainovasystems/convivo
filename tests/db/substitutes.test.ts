import { beforeAll, describe, expect, it } from "vitest";

import { createActiveListing, signedContractFor } from "./fixtures";
import { as, createTestDb, createUser, type Db } from "./helpers";

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
});

describe("proponer sustituto", () => {
  it("lo pide quien alquila; si el casero acepta, el anuncio vuelve a publicarse", async () => {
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
    await db.query("update public.listings set status = 'paused' where id = $1", [listing]);

    await expect(as(db, landlord, (tx) => tx.query("select public.request_substitute($1, current_date + 30)", [contract]))).rejects.toThrow(/no encontrado/);
    await as(db, tenant, (tx) => tx.query("select public.request_substitute($1, current_date + 30, 'Me mudo')", [contract]));
    await expect(as(db, tenant, (tx) => tx.query("select public.answer_substitute($1, true)", [contract]))).rejects.toThrow(/no encontrado/);
    await as(db, landlord, (tx) => tx.query("select public.answer_substitute($1, true)", [contract]));
    expect((await db.query<{ status: string }>("select status from public.listings where id = $1", [listing])).rows[0].status).toBe("active");
  });

  it("los canales de llegada solo los ve un admin", async () => {
    const u = await createUser(db, "Cualquiera");
    expect((await as(db, u, (tx) => tx.query("select * from public.admin_landlord_channels()"))).rows).toHaveLength(0);
  });
});
