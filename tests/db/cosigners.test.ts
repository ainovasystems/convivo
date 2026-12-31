import { beforeAll, describe, expect, it } from "vitest";

import { addContractParties, createActiveListing, PARTIES_TEXT } from "./fixtures";
import { as, createTestDb, createUser, type Db } from "./helpers";

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
});

const interestOf = async (listing: string, landlord: string, user: string) => {
  const id = await as(db, user, async (tx) =>
    (
      await tx.query<{ id: string }>(
        "insert into public.interests (listing_id, from_user, message) values ($1, $2, 'Hola, me interesa mucho el piso entero.') returning id",
        [listing, user],
      )
    ).rows[0].id,
  );
  await as(db, landlord, (tx) => tx.query("update public.interests set status = 'accepted' where id = $1", [id]));
  return id;
};

async function setup() {
  const landlord = await createUser(db, "Marta Casera");
  const lead = await createUser(db, "Pablo Principal");
  const other = await createUser(db, "Olga Segunda");
  const listing = (await createActiveListing(db, landlord, "flat")).id;
  const leadInterest = await interestOf(listing, landlord, lead);
  const otherInterest = await interestOf(listing, landlord, other);
  const terms = { landlord_name: "Marta Casera García", tenant_name: "Pablo Principal López", start_date: "2099-01-01", end_date: "" };
  const contract = await as(db, landlord, async (tx) =>
    (
      await tx.query<{ id: string }>(
        `insert into public.contracts (listing_id, interest_id, landlord_id, tenant_id, kind, template_version, terms)
         values ($1, $2, $3, $4, 'flat_habitual', 'prueba', $5) returning id`,
        [listing, leadInterest, landlord, lead, JSON.stringify(terms)],
      )
    ).rows[0].id,
  );
  await addContractParties(db, contract);
  return { landlord, lead, other, otherInterest, contract };
}

const TEXT = `${PARTIES_TEXT}Olga Segunda Ruiz, con DNI 00000000T y domicilio en Calle Cosignataria 4, Lugo. ${"Cláusula de prueba. ".repeat(20)}`;

describe("piso entero con varios inquilinos", () => {
  it("cada uno escribe sus datos, firman antes los demás y todos quedan en la estancia", async () => {
    const c = await setup();
    const stranger = await createUser(db, "Ajena");
    await expect(as(db, c.lead, (tx) => tx.query("select public.add_cosigner($1, $2)", [c.contract, c.otherInterest]))).rejects.toThrow(/no encontrado/);
    await as(db, c.landlord, (tx) => tx.query("select public.add_cosigner($1, $2)", [c.contract, c.otherInterest]));

    const send = () => as(db, c.landlord, (tx) => tx.query("select public.send_contract($1, $2)", [c.contract, TEXT]));
    await expect(send()).rejects.toThrow(/Faltan datos/);
    await as(db, c.other, (tx) =>
      tx.query("select public.save_cosigner_details($1, 'Olga Segunda Ruiz', 'dni_nie', '00000000t', 'Calle Cosignataria 4, Lugo', 'olga@example.test')", [c.contract]),
    );
    await send();

    const hash = (await db.query<{ h: string }>("select document_hash h from public.contracts where id = $1", [c.contract])).rows[0].h;
    const sign = (user: string, name: string) => as(db, user, (tx) => tx.query("select public.sign_contract($1, $2, $3)", [c.contract, name, hash]));
    await expect(sign(c.lead, "Pablo Principal López")).rejects.toThrow(/Antes tienen que firmar/);

    expect((await as(db, c.other, (tx) => tx.query("select 1 from public.contracts where id = $1", [c.contract]))).rows).toHaveLength(1);
    expect((await as(db, c.other, (tx) => tx.query("select 1 from public.contract_parties where contract_id = $1", [c.contract]))).rows).toHaveLength(0);
    expect((await as(db, stranger, (tx) => tx.query("select 1 from public.contract_cosigners"))).rows).toHaveLength(0);

    await as(db, c.other, (tx) => tx.query("select public.sign_cosigner($1, 'olga segunda ruiz', $2)", [c.contract, hash]));
    await sign(c.lead, "Pablo Principal López");
    await sign(c.landlord, "Marta Casera García");
    const stay = await db.query(
      "select 1 from public.stay_participants p join public.contracts c on c.stay_id = p.stay_id where c.id = $1 and p.user_id = $2 and p.confirmed_at is not null",
      [c.contract, c.other],
    );
    expect(stay.rows).toHaveLength(1);
  });

  it("al cancelar se borran sus datos", async () => {
    const c = await setup();
    await as(db, c.landlord, (tx) => tx.query("select public.add_cosigner($1, $2)", [c.contract, c.otherInterest]));
    await as(db, c.landlord, (tx) => tx.query("select public.cancel_contract($1)", [c.contract]));
    expect((await db.query("select 1 from public.contract_cosigners where contract_id = $1", [c.contract])).rows).toHaveLength(0);
  });
});
