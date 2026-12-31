import { beforeAll, describe, expect, it } from "vitest";

import { addContractParties, createActiveListing, PARTIES_TEXT } from "./fixtures";
import { as, createTestDb, createUser, type Db } from "./helpers";

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
});

const HASH = async (id: string) =>
  (await db.query<{ h: string }>("select document_hash h from public.contracts where id = $1", [id])).rows[0].h;

async function sentContract() {
  const landlord = await createUser(db, "Marta Casera");
  const tenant = await createUser(db, "Pablo Inquilino");
  const listing = (await createActiveListing(db, landlord)).id;
  const interest = await as(db, tenant, async (tx) =>
    (
      await tx.query<{ id: string }>(
        "insert into public.interests (listing_id, from_user, message) values ($1, $2, 'Hola, me interesa mucho la habitación.') returning id",
        [listing, tenant],
      )
    ).rows[0],
  );
  await as(db, landlord, (tx) => tx.query("update public.interests set status = 'accepted' where id = $1", [interest.id]));
  const terms = { landlord_name: "Marta Casera García", tenant_name: "Pablo Inquilino López", start_date: "2027-09-01", end_date: "" };
  const contract = await as(db, landlord, async (tx) =>
    (
      await tx.query<{ id: string }>(
        `insert into public.contracts (listing_id, interest_id, landlord_id, tenant_id, kind, template_version, terms)
         values ($1, $2, $3, $4, 'room_habitual', 'prueba', $5) returning id`,
        [listing, interest.id, landlord, tenant, JSON.stringify(terms)],
      )
    ).rows[0].id,
  );
  await addContractParties(db, contract);
  await as(db, landlord, (tx) => tx.query("select public.send_contract($1, $2)", [contract, `${PARTIES_TEXT}${"Cláusula del contrato de prueba. ".repeat(20)}`]));
  return { contract, landlord, tenant };
}

const issue = (c: { contract: string }, user: string, code: string) =>
  db.query("select public.issue_signature_code($1, $2, $3, 'ip', 'ua')", [c.contract, user, code]);
const verify = (c: { contract: string }, user: string, code: string) =>
  as(db, user, async (tx) => (await tx.query<{ ok: boolean }>("select public.verify_signature_code($1, $2) ok", [c.contract, code])).rows[0].ok);
const sign = async (c: { contract: string }, user: string, name: string) => {
  const hash = await HASH(c.contract);
  return as(db, user, (tx) => tx.query("select public.sign_contract($1, $2, $3)", [c.contract, name, hash]));
};

describe("firma con código de un solo uso", () => {
  beforeAll(async () => {
    await db.query("update private.signature_settings set require_code = true");
  });

  it("sin código no se firma; con el código correcto sí, y queda la constancia", async () => {
    const c = await sentContract();
    await expect(sign(c, c.tenant, "Pablo Inquilino López")).rejects.toThrow(/código que te hemos enviado/);
    await issue(c, c.tenant, "123456");
    await expect(sign(c, c.tenant, "Pablo Inquilino López")).rejects.toThrow(/código/);
    expect(await verify(c, c.tenant, "000000")).toBe(false);
    expect(await verify(c, c.tenant, "123456")).toBe(true);
    await sign(c, c.tenant, "Pablo Inquilino López");
    const rows = await as(db, c.landlord, async (tx) =>
      (await tx.query<{ role: string; email: string; code_verified_at: Date }>("select role, email, code_verified_at from public.signature_evidence where contract_id = $1", [c.contract])).rows,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].role).toBe("tenant");
    expect(rows[0].email).toContain("@");
    expect(rows[0].code_verified_at).toBeTruthy();
  });

  it("el código de una parte no vale para la otra, y a los 5 fallos se anula", async () => {
    const c = await sentContract();
    await issue(c, c.tenant, "111111");
    expect(await verify(c, c.landlord, "111111")).toBe(false);
    for (let i = 0; i < 5; i++) expect(await verify(c, c.tenant, "222222")).toBe(false);
    expect(await verify(c, c.tenant, "111111")).toBe(false);
  });

  it("caduca a los 15 minutos y hay un máximo de 5 envíos por hora", async () => {
    const c = await sentContract();
    await issue(c, c.tenant, "333333");
    await db.query("update public.signature_codes set sent_at = now() - interval '16 minutes' where contract_id = $1", [c.contract]);
    expect(await verify(c, c.tenant, "333333")).toBe(false);
    for (let i = 0; i < 4; i++) await issue(c, c.tenant, "444444");
    await expect(issue(c, c.tenant, "555555")).rejects.toThrow(/demasiados códigos/);
  });

  it("el usuario no puede emitirse códigos ni leerlos, y un extraño no ve la constancia", async () => {
    const c = await sentContract();
    await expect(
      as(db, c.tenant, (tx) => tx.query("select public.issue_signature_code($1, $2, '123456')", [c.contract, c.tenant])),
    ).rejects.toThrow(/permission denied/);
    await expect(as(db, c.tenant, (tx) => tx.query("select * from public.signature_codes"))).rejects.toThrow(/permission denied/);
    await issue(c, c.tenant, "123456");
    await verify(c, c.tenant, "123456");
    await sign(c, c.tenant, "Pablo Inquilino López");
    const stranger = await createUser(db, "Otra Persona");
    const seen = await as(db, stranger, async (tx) => (await tx.query("select role from public.signature_evidence")).rows);
    expect(seen).toEqual([]);
  });

  it("al cancelar se borran los códigos y la constancia", async () => {
    const c = await sentContract();
    await issue(c, c.tenant, "123456");
    await verify(c, c.tenant, "123456");
    await sign(c, c.tenant, "Pablo Inquilino López");
    await as(db, c.landlord, (tx) => tx.query("select public.cancel_contract($1)", [c.contract]));
    const left = await db.query(
      "select contract_id from public.signature_evidence where contract_id = $1 union all select contract_id from public.signature_codes where contract_id = $1",
      [c.contract],
    );
    expect(left.rows).toEqual([]);
  });
});
