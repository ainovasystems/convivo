import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createActiveListing, PARTIES_TEXT, addContractParties } from "./fixtures";
import { as, createTestDb, createUser, type Db } from "./helpers";

/** Arreglos de la auditoría 4A: aviso de contrato cancelado (menor 22) y archivar anuncios cerrados. */
let db: Db;
beforeAll(async () => {
  db = await createTestDb();
});
afterAll(async () => {
  await db.close();
});

const MSG = "Hola, me encaja mucho la habitación. ¿Podría verla esta semana?";
const TEXT = "CONTRATO DE ARRENDAMIENTO DE HABITACIÓN\n\n" + PARTIES_TEXT + "Cláusula de prueba con texto suficiente. ".repeat(20);
const TERMS = {
  landlord_name: "Ana Casera López",
  tenant_name: "Bruno Inquilino Pérez",
  address: "Rúa da Raíña 12, 2º B, 27001 Lugo",
  monthly_rent: 320,
  deposit: 320,
  payment_day: 5,
  start_date: "2027-09-01",
  end_date: "2028-06-30",
};

async function sentContract() {
  const host = await createUser(db, "Ana Casera");
  const guest = await createUser(db, "Bruno Inquilino");
  const listing = (await createActiveListing(db, host)).id;
  const interest = await as(db, guest, async (tx) =>
    (await tx.query<{ id: string }>("insert into public.interests (listing_id, from_user, message) values ($1, $2, $3) returning id", [listing, guest, MSG])).rows[0].id,
  );
  await as(db, host, (tx) => tx.query("update public.interests set status = 'accepted' where id = $1", [interest]));
  const id = await as(db, host, async (tx) =>
    (await tx.query<{ id: string }>(
      `insert into public.contracts (listing_id, interest_id, landlord_id, tenant_id, kind, template_version, terms)
       values ($1, $2, $3, $4, 'room_habitual', 'v1', $5) returning id`,
      [listing, interest, host, guest, JSON.stringify(TERMS)],
    )).rows[0].id,
  );
  await addContractParties(db, id);
  await as(db, host, (tx) => tx.query("select public.send_contract($1, $2)", [id, TEXT]));
  return { host, guest, listing, id };
}

describe("aviso de contrato cancelado (menor 22)", () => {
  it("dice qué contrato, quién lo canceló y cuándo", async () => {
    const c = await sentContract();
    const { rows: listing } = await db.query<{ title: string }>("select title from public.listings where id = $1", [c.listing]);
    await as(db, c.guest, (tx) => tx.query("select public.cancel_contract($1)", [c.id]));
    const { rows } = await db.query<{ title: string; body: string; url: string }>(
      "select title, body, url from public.notifications where user_id = $1 and kind = 'contract_cancelled'",
      [c.host],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].title).toBe(`Se ha cancelado el contrato de «${listing[0].title}»`);
    expect(rows[0].body).toMatch(/^Bruno Inquilino canceló el contrato el \d{2}\/\d{2}\/\d{4}, antes de que firmarais los dos\.$/);
    expect(rows[0].url).toBe(`/contratos/${c.id}`);
    const { rows: contract } = await db.query<{ cancelled_by: string; cancelled_at: string | null }>(
      "select cancelled_by, cancelled_at from public.contracts where id = $1",
      [c.id],
    );
    expect(contract[0].cancelled_by).toBe(c.guest);
    expect(contract[0].cancelled_at).not.toBeNull();
  });
});

describe("archivar anuncios cerrados", () => {
  const archive = (user: string, listing: string) =>
    as(db, user, (tx) => tx.query("insert into public.listing_archives (listing_id, owner_id) values ($1, $2)", [listing, user]));

  it("el dueño archiva un anuncio cerrado, lo ve en su lista de archivados y lo puede devolver", async () => {
    const owner = await createUser(db, "Dueña Archivo");
    const listing = (await createActiveListing(db, owner)).id;
    await expect(archive(owner, listing)).rejects.toThrow(/row-level security/);
    await as(db, owner, (tx) => tx.query("update public.listings set status = 'closed' where id = $1", [listing]));
    await archive(owner, listing);
    const mine = await as(db, owner, (tx) => tx.query<{ listing_id: string }>("select listing_id from public.listing_archives"));
    expect(mine.rows.map((r) => r.listing_id)).toEqual([listing]);
    // El anuncio no cambia: sigue cerrado y sigue existiendo.
    const { rows } = await db.query<{ status: string }>("select status from public.listings where id = $1", [listing]);
    expect(rows[0].status).toBe("closed");
    const back = await as(db, owner, (tx) => tx.query("delete from public.listing_archives where listing_id = $1", [listing]));
    expect(back.affectedRows).toBe(1);
  });

  it("nadie archiva ni ve los archivados de otro; anon no tiene acceso", async () => {
    const owner = await createUser(db, "Dueño Ajeno");
    const intruder = await createUser(db, "Intrusa");
    const listing = (await createActiveListing(db, owner)).id;
    await as(db, owner, (tx) => tx.query("update public.listings set status = 'closed' where id = $1", [listing]));
    await expect(
      as(db, intruder, (tx) => tx.query("insert into public.listing_archives (listing_id, owner_id) values ($1, $2)", [listing, intruder])),
    ).rejects.toThrow(/row-level security/);
    await expect(
      as(db, intruder, (tx) => tx.query("insert into public.listing_archives (listing_id, owner_id) values ($1, $2)", [listing, owner])),
    ).rejects.toThrow(/row-level security/);
    await archive(owner, listing);
    const seen = await as(db, intruder, (tx) => tx.query("select * from public.listing_archives where listing_id = $1", [listing]));
    expect(seen.rows).toHaveLength(0);
    const removed = await as(db, intruder, (tx) => tx.query("delete from public.listing_archives where listing_id = $1", [listing]));
    expect(removed.affectedRows).toBe(0);
    await expect(as(db, null, (tx) => tx.query("select * from public.listing_archives"))).rejects.toThrow(/permission denied/);
  });
});
