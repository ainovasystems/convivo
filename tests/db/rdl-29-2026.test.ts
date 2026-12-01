import { createHash } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { PARTIES, PARTIES_TEXT, addContractParties, createActiveListing } from "./fixtures";
import { as, createTestDb, createUser, type Db } from "./helpers";

/**
 * Contratos y fianza: adaptación al RDL 29/2026 (bloque 1). Lo que impone la
 * base de datos: tipos nuevos, datos de las partes solo para las partes (ni los
 * admins), envío y firma solo con esos datos dentro del texto, y el anexo del
 * temporal privado y con su huella en el texto.
 */
let db: Db;
beforeAll(async () => {
  db = await createTestDb();
});
afterAll(async () => {
  await db.close();
});

const MSG = "Hola, me encaja mucho la habitación. ¿Podría verla esta semana?";
const BODY = "Cláusula de prueba con texto suficiente. ".repeat(20);
const TEXT = "CONTRATO DE ARRENDAMIENTO DE VIVIENDA\n\n" + PARTIES_TEXT + BODY;
const sha = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");
const TERMS = { landlord_name: "Ana Casera López", tenant_name: "Bruno Inquilino Pérez", monthly_rent: 320, deposit: 320, start_date: "2027-09-01", end_date: "2028-06-30" };
const ANNEX_SHA = "b".repeat(64);

async function world(listingKind: "room" | "flat" = "room") {
  const host = await createUser(db, "Ana Casera");
  const guest = await createUser(db, "Bruno Inquilino");
  const other = await createUser(db, "Carla Ajena");
  const listing = (await createActiveListing(db, host, listingKind)).id;
  const interest = await as(db, guest, async (tx) =>
    (await tx.query<{ id: string }>("insert into public.interests (listing_id, from_user, message) values ($1, $2, $3) returning id", [listing, guest, MSG])).rows[0].id,
  );
  await as(db, host, (tx) => tx.query("update public.interests set status = 'accepted' where id = $1", [interest]));
  return { host, guest, other, listing, interest };
}
type World = Awaited<ReturnType<typeof world>>;

const draft = (w: World, kind = "room_habitual") =>
  as(db, w.host, async (tx) =>
    (await tx.query<{ id: string }>(
      `insert into public.contracts (listing_id, interest_id, landlord_id, tenant_id, kind, template_version, terms)
       values ($1, $2, $3, $4, $5::public.contract_kind, 'v1', $6) returning id`,
      [w.listing, w.interest, w.host, w.guest, kind, JSON.stringify(TERMS)],
    )).rows[0].id,
  );
const send = (user: string, id: string, text = TEXT) => as(db, user, (tx) => tx.query("select public.send_contract($1, $2)", [id, text]));
const writeParty = (user: string, id: string, role: "landlord" | "tenant", idNumber: string, userId = user) =>
  as(db, user, (tx) =>
    tx.query(
      "insert into public.contract_parties (contract_id, role, user_id, id_number, address, email) values ($1, $2, $3, $4, $5, $6)",
      [id, role, userId, idNumber, PARTIES[role].address, PARTIES[role].email],
    ),
  );
const notices = (user: string) =>
  as(db, user, async (tx) => (await tx.query<{ kind: string; pending: boolean; needs_action: boolean; url: string }>("select * from public.my_notifications()")).rows);

describe("RDL 29/2026 · datos de las partes", () => {
  it("al preparar el borrador se avisa a la parte arrendataria, y el aviso queda atendido al completar sus datos", async () => {
    const w = await world();
    const id = await draft(w);
    const before = (await notices(w.guest)).find((n) => n.kind === "contract_details_needed");
    expect(before).toMatchObject({ url: `/contratos/${id}`, needs_action: true, pending: true });
    await writeParty(w.guest, id, "tenant", "x-1234567-l");
    const after = (await notices(w.guest)).find((n) => n.kind === "contract_details_needed");
    expect(after?.pending).toBe(false);
    // Se guarda normalizado.
    const row = await as(db, w.guest, async (tx) => (await tx.query<{ id_number: string }>("select id_number from public.contract_parties where contract_id = $1", [id])).rows[0]);
    expect(row.id_number).toBe("X1234567L");
  });

  it("cada parte escribe solo los suyos, con un DNI/NIE válido, y solo mientras el contrato está en borrador", async () => {
    const w = await world();
    const id = await draft(w);
    await expect(writeParty(w.host, id, "tenant", "X1234567L", w.guest)).rejects.toThrow();
    await expect(writeParty(w.host, id, "tenant", "X1234567L", w.host)).rejects.toThrow(/sus propios datos/);
    await expect(writeParty(w.other, id, "tenant", "X1234567L", w.other)).rejects.toThrow(/sus propios datos/);
    await expect(writeParty(w.host, id, "landlord", "12345678A")).rejects.toThrow(/contract_parties_id_number/);
    await addContractParties(db, id);
    // El «upsert» de la API puede escribir las columnas clave, pero no cambiarlas.
    await expect(
      as(db, w.guest, (tx) => tx.query("update public.contract_parties set role = 'landlord' where contract_id = $1 and role = 'tenant'", [id])),
    ).rejects.toThrow();
    await expect(
      as(db, w.guest, (tx) => tx.query("update public.contract_parties set user_id = $2 where contract_id = $1 and role = 'tenant'", [id, w.host])),
    ).rejects.toThrow();
    await send(w.host, id);
    await expect(
      as(db, w.guest, (tx) => tx.query("update public.contract_parties set address = 'Otra calle 1, 27001 Lugo' where contract_id = $1", [id])),
    ).rejects.toThrow(/ya se ha enviado/);
  });

  it("solo los ven las dos partes: ni terceros ni los admins (tampoco el texto del contrato)", async () => {
    const w = await world();
    const id = await draft(w);
    await addContractParties(db, id);
    await send(w.host, id);
    await db.query("insert into public.admin_users (user_id) values ($1)", [w.other]);
    const read = (user: string | null, table: string) =>
      as(db, user, async (tx) => (await tx.query(`select * from public.${table} where ${table === "contracts" ? "id" : "contract_id"} = $1`, [id])).rows);
    expect(await read(w.host, "contract_parties")).toHaveLength(2);
    expect(await read(w.guest, "contract_parties")).toHaveLength(2);
    expect(await read(w.other, "contract_parties")).toEqual([]);
    expect(await read(w.other, "contracts")).toEqual([]);
    await expect(read(null, "contract_parties")).rejects.toThrow(/permission denied/);
  });

  it("al cancelar el contrato se borran los datos de las partes", async () => {
    const w = await world();
    const id = await draft(w);
    await addContractParties(db, id);
    await as(db, w.guest, (tx) => tx.query("select public.cancel_contract($1)", [id]));
    expect((await db.query("select 1 from public.contract_parties where contract_id = $1", [id])).rows).toEqual([]);
  });
});

describe("RDL 29/2026 · enviar y firmar", () => {
  it("sin los datos de las dos partes no se envía, y el texto tiene que llevarlos", async () => {
    const w = await world();
    const id = await draft(w);
    await writeParty(w.host, id, "landlord", PARTIES.landlord.id_number);
    await expect(send(w.host, id)).rejects.toThrow(/DNI\/NIE, el domicilio o el email/);
    await writeParty(w.guest, id, "tenant", PARTIES.tenant.id_number);
    await expect(send(w.host, id, "CONTRATO\n\n" + BODY)).rejects.toThrow(/no lleva los datos de las partes/);
    await send(w.host, id);
    const sign = (user: string, name: string) =>
      as(db, user, (tx) => tx.query("select public.sign_contract($1, $2, $3)", [id, name, sha(TEXT)]));
    await sign(w.guest, "Bruno Inquilino Pérez");
    await sign(w.host, "Ana Casera López");
    const c = (await db.query<{ status: string }>("select status from public.contracts where id = $1", [id])).rows[0];
    expect(c.status).toBe("signed");
  });

  it("un contrato enviado sin los datos de las partes (plantilla anterior) no se puede firmar", async () => {
    const w = await world();
    const id = await draft(w);
    await addContractParties(db, id);
    await send(w.host, id);
    // Simula un contrato enviado antes de este bloque: sin filas de datos.
    await db.query("delete from public.contract_parties where contract_id = $1", [id]);
    await expect(
      as(db, w.guest, (tx) => tx.query("select public.sign_contract($1, $2, $3)", [id, "Bruno Inquilino Pérez", sha(TEXT)])),
    ).rejects.toThrow(/plantilla anterior/);
  });

  it("la plantilla de habitación por el Código Civil ya no se envía; un borrador antiguo pasa a un tipo nuevo", async () => {
    const w = await world();
    const id = await draft(w, "room");
    await addContractParties(db, id);
    await expect(send(w.host, id)).rejects.toThrow(/Esa plantilla ya no existe/);
    await as(db, w.host, (tx) => tx.query("update public.contracts set kind = 'room_habitual' where id = $1", [id]));
    await expect(as(db, w.host, (tx) => tx.query("update public.contracts set kind = 'room' where id = $1", [id]))).rejects.toThrow(/ya no existe/);
    await expect(as(db, w.host, (tx) => tx.query("update public.contracts set kind = 'flat_habitual' where id = $1", [id]))).rejects.toThrow(/no corresponde al anuncio/);
    await send(w.host, id);
  });

  it("un piso admite vivienda habitual y temporal, pero no los tipos de habitación", async () => {
    const w = await world("flat");
    await expect(draft(w, "room_seasonal")).rejects.toThrow(/no corresponde al anuncio/);
    const id = await draft(w, "flat_seasonal");
    expect(id).toBeTruthy();
  });
});

describe("RDL 29/2026 · anexo del contrato temporal", () => {
  const putAnnex = (user: string, id: string, hash = ANNEX_SHA) =>
    as(db, user, (tx) =>
      tx.query(
        `insert into public.contract_annexes (contract_id, path, file_name, mime_type, size_bytes, sha256, uploaded_by)
         values ($1::uuid, $1::text || '/' || gen_random_uuid() || '.pdf', 'documento-causa.pdf', 'application/pdf', 1000, $2, $3)
         on conflict (contract_id) do update set path = excluded.path, sha256 = excluded.sha256`,
        [id, hash, user],
      ),
    );

  it("sin anexo no se envía un temporal, y su huella tiene que estar en el texto", async () => {
    const w = await world();
    const id = await draft(w, "room_seasonal");
    await addContractParties(db, id);
    await expect(send(w.host, id)).rejects.toThrow(/documento que acredita la causa/);
    // Lo puede adjuntar cualquiera de las dos partes (normalmente lo tiene el inquilino).
    await putAnnex(w.guest, id);
    await expect(send(w.host, id)).rejects.toThrow(/no corresponde al anexo/);
    await send(w.host, id, TEXT + `Anexo I: ${ANNEX_SHA}`);
    await expect(putAnnex(w.guest, id, "c".repeat(64))).rejects.toThrow(/ya no se puede cambiar/);
  });

  it("solo lo ven las dos partes, y el fichero del bucket privado solo lo suben o borran ellas con el contrato en borrador", async () => {
    const w = await world();
    const id = await draft(w, "room_seasonal");
    await putAnnex(w.host, id);
    expect((await as(db, w.guest, (tx) => tx.query("select * from public.contract_annexes where contract_id = $1", [id]))).rows).toHaveLength(1);
    expect((await as(db, w.other, (tx) => tx.query("select * from public.contract_annexes where contract_id = $1", [id]))).rows).toEqual([]);
    await expect(putAnnex(w.other, id)).rejects.toThrow();

    const name = `${id}/${crypto.randomUUID()}.pdf`;
    const upload = (user: string, n = name) =>
      as(db, user, (tx) => tx.query("insert into storage.objects (bucket_id, name, owner) values ('contract-annexes', $1, $2)", [n, user]));
    await expect(upload(w.other)).rejects.toThrow();
    await upload(w.guest);
    expect((await as(db, w.host, (tx) => tx.query("select name from storage.objects where name = $1", [name]))).rows).toHaveLength(1);
    expect((await as(db, w.other, (tx) => tx.query("select name from storage.objects where name = $1", [name]))).rows).toEqual([]);

    await addContractParties(db, id);
    await send(w.host, id, TEXT + `Anexo I: ${ANNEX_SHA}`);
    await expect(upload(w.guest, `${id}/${crypto.randomUUID()}.pdf`)).rejects.toThrow();
    expect((await as(db, w.guest, (tx) => tx.query("delete from storage.objects where name = $1", [name]))).affectedRows).toBe(0);
  });
});
