import { beforeAll, describe, expect, it } from "vitest";

import { addContractParties, createActiveListing, PARTIES_TEXT } from "./fixtures";
import { as, createTestDb, createUser, type Db } from "./helpers";

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
});

const TEXT = `${PARTIES_TEXT}${"Cláusula del contrato de prueba. ".repeat(20)}`;

async function draft(opts: { role?: "owner" | "tenant"; address?: string; landlord?: string } = {}) {
  const landlord = opts.landlord ?? (await createUser(db, "Marta Casera"));
  const tenant = await createUser(db, "Pablo Inquilino");
  const listing = (await createActiveListing(db, landlord)).id;
  if (opts.role === "tenant") {
    await db.query("update public.listings set publisher_role = 'tenant', sublet_consent_at = now() where id = $1", [listing]);
  }
  await db.query("insert into public.listing_addresses (listing_id, address_line, floor_door, postal_code) values ($1, $2, '1A', '27001')", [
    listing,
    opts.address ?? `Calle ${listing}`,
  ]);
  const interest = await as(db, tenant, async (tx) =>
    (
      await tx.query<{ id: string }>(
        "insert into public.interests (listing_id, from_user, message) values ($1, $2, 'Hola, me interesa mucho la habitación.') returning id",
        [listing, tenant],
      )
    ).rows[0],
  );
  await as(db, landlord, (tx) => tx.query("update public.interests set status = 'accepted' where id = $1", [interest.id]));
  const today = (await db.query<{ d: string }>("select private.today_es()::text d")).rows[0].d;
  const terms = { landlord_name: "Marta Casera García", tenant_name: "Pablo Inquilino López", start_date: today, end_date: "" };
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
  return { landlord, tenant, listing, contract };
}

type Draft = Awaited<ReturnType<typeof draft>>;
const sendWithoutConsent = (c: Draft) => as(db, c.landlord, (tx) => tx.query("select public.send_contract($1, $2)", [c.contract, TEXT]));
const send = async (c: Draft) => {
  await as(db, c.landlord, (tx) => tx.query("select public.record_contract_consent($1, 'prueba')", [c.contract]));
  return sendWithoutConsent(c);
};
const signBoth = async (c: Draft) => {
  const hash = (await db.query<{ h: string }>("select document_hash h from public.contracts where id = $1", [c.contract])).rows[0].h;
  for (const [user, name] of [
    [c.tenant, "Pablo Inquilino López"],
    [c.landlord, "Marta Casera García"],
  ]) {
    await as(db, user, (tx) => tx.query("select public.sign_contract($1, $2, $3)", [c.contract, name, hash]));
  }
};
const fee = async (id: string) =>
  (await db.query<{ status: string; amount_cents: number; would_pay: boolean | null }>("select status, amount_cents, would_pay from public.contract_fees where contract_id = $1", [id])).rows[0];
const saveCard = (user: string) =>
  db.query(
    `insert into public.billing_cards (user_id, customer_ref, payment_method_ref, brand, last4) values ($1, 'cus', 'pm', 'visa', '4242')
     on conflict (user_id) do update set saved_at = now()`,
    [user],
  );
const due = async () => (await db.query<{ contract_id: string; status: string }>("select contract_id, status from public.fees_due()")).rows;
const result = (id: string, outcome: string) => db.query("select public.record_fee_result($1, $2, 'ref')", [id, outcome]);

describe("cobro apagado (piloto)", () => {
  it("se envía sin tarjeta, consta el precio y se puede decir si se pagaría", async () => {
    const c = await draft();
    await send(c);
    expect(await fee(c.contract)).toMatchObject({ status: "pilot", amount_cents: 4900 });
    await as(db, c.landlord, (tx) => tx.query("select public.answer_pilot_fee($1, true)", [c.contract]));
    expect((await fee(c.contract)).would_pay).toBe(true);
    await signBoth(c);
    expect((await due()).map((d) => d.contract_id)).not.toContain(c.contract);
  });

  it("solo un admin enciende el cobro", async () => {
    const u = await createUser(db, "Cualquiera");
    await expect(as(db, u, (tx) => tx.query("select public.admin_set_charging('ES-GA', true)"))).rejects.toThrow(/Solo administradores/);
    await expect(as(db, u, (tx) => tx.query("update public.billing_regions set charging_active = true"))).rejects.toThrow(/permission denied/);
  });
});

describe("cobro activado en Galicia", () => {
  beforeAll(async () => {
    await db.query("update public.billing_regions set charging_active = true where code = 'ES-GA'");
  });

  it("sin tarjeta no se envía; con ella se cobra el día de entrada, una sola vez", async () => {
    const c = await draft();
    await expect(send(c)).rejects.toThrow(/Guarda una tarjeta/);
    await saveCard(c.landlord);
    await send(c);
    expect(await fee(c.contract)).toMatchObject({ status: "pending", amount_cents: 4900 });
    expect((await due()).map((d) => d.contract_id)).not.toContain(c.contract); // aún sin firmar
    await signBoth(c);
    expect((await due()).map((d) => d.contract_id)).toContain(c.contract);
    await result(c.contract, "paid");
    await result(c.contract, "failed");
    expect((await fee(c.contract)).status).toBe("paid");
  });

  it("con tarjeta pero sin marcar la casilla del desistimiento no se envía", async () => {
    const c = await draft();
    await saveCard(c.landlord);
    await expect(sendWithoutConsent(c)).rejects.toThrow(/marca la casilla/);
    await expect(
      as(db, c.tenant, (tx) => tx.query("select public.record_contract_consent($1, 'prueba')", [c.contract])),
    ).rejects.toThrow(/no encontrado/);
  });

  it("desistir del Plan Casero devuelve el precio menos lo ya prestado, solo en 14 días y solo su dueño", async () => {
    const c = await draft();
    const activate = (ref: string) => db.query("select public.activate_plan($1, $2, $3)", [c.landlord, c.listing, ref]);
    await activate(`ref-${c.listing}`);
    const plan = (await db.query<{ id: string }>("select id from public.billing_plans where user_id = $1", [c.landlord])).rows[0].id;
    const withdraw = (user: string) => as(db, user, (tx) => tx.query<{ r: number }>("select public.withdraw_plan($1) r", [plan]));
    await expect(withdraw(c.tenant)).rejects.toThrow(/no encontrado/);
    // Con un contrato ya firmado bajo el plan se descuenta su tarifa de habitación.
    await send(c);
    expect((await fee(c.contract)).status).toBe("plan");
    await signBoth(c);
    expect((await withdraw(c.landlord)).rows[0].r).toBe(12900 - 4900);
    expect((await db.query("select * from public.plan_refunds_due()")).rows).toHaveLength(1);
    await db.query("select public.record_plan_refund($1)", [plan]);
    expect((await db.query("select * from public.plan_refunds_due()")).rows).toHaveLength(0);
    await db.query("update public.billing_plans set withdrawn_at = null, starts_at = now() - interval '15 days' where id = $1", [plan]);
    await expect(withdraw(c.landlord)).rejects.toThrow(/14 días/);
  });

  it("si el cargo falla, no puede publicar ni preparar contratos hasta guardar otra tarjeta", async () => {
    const c = await draft();
    await saveCard(c.landlord);
    await send(c);
    await signBoth(c);
    await result(c.contract, "failed");
    await expect(createActiveListing(db, c.landlord)).rejects.toThrow(/pago pendiente/);
    await saveCard(c.landlord);
    expect((await fee(c.contract)).status).toBe("pending");
    await expect(createActiveListing(db, c.landlord)).resolves.toBeTruthy();
  });

  it("«no llegó a entrar» solo lo perdona la parte arrendataria; ya cobrado, se devuelve", async () => {
    const c = await draft();
    await saveCard(c.landlord);
    await send(c);
    await signBoth(c);
    await result(c.contract, "paid");
    await expect(as(db, c.tenant, (tx) => tx.query("select public.answer_no_entry($1, true)", [c.contract]))).rejects.toThrow(/nada que confirmar/);
    await as(db, c.landlord, (tx) => tx.query("select public.report_no_entry($1)", [c.contract]));
    expect((await fee(c.contract)).status).toBe("paid");
    await expect(as(db, c.landlord, (tx) => tx.query("select public.answer_no_entry($1, true)", [c.contract]))).rejects.toThrow(/nada que confirmar/);
    await as(db, c.tenant, (tx) => tx.query("select public.answer_no_entry($1, true)", [c.contract]));
    expect((await fee(c.contract)).status).toBe("refund_due");
    expect(await due()).toContainEqual(expect.objectContaining({ contract_id: c.contract, status: "refund_due" }));
    await result(c.contract, "refunded");
    expect((await fee(c.contract)).status).toBe("refunded");
  });

  it("el Plan Casero cubre la vivienda", async () => {
    const c = await draft({ address: "Rúa do Plan 1" });
    await db.query(
      "insert into public.billing_plans (user_id, listing_id, dwelling_key, ends_at) values ($1, $2, private.dwelling_key($2), now() + interval '1 year')",
      [c.landlord, c.listing],
    );
    await send(c);
    expect((await fee(c.contract)).status).toBe("plan");
  });

  it("quien realquila no paga por su vivienda; una segunda va a revisión", async () => {
    const first = await draft({ role: "tenant", address: "Rúa A 1" });
    await send(first);
    expect(await fee(first.contract)).toMatchObject({ status: "sublet", amount_cents: 0 });
    const second = await draft({ role: "tenant", address: "Rúa B 2", landlord: first.landlord });
    await saveCard(first.landlord);
    await send(second);
    expect((await fee(second.contract)).status).toBe("review");
  });

  it("al cancelar no queda nada que cobrar, y nadie ajeno ve tarifas ni tarjetas", async () => {
    const c = await draft();
    await saveCard(c.landlord);
    await send(c);
    await as(db, c.landlord, (tx) => tx.query("select public.cancel_contract($1)", [c.contract]));
    expect((await fee(c.contract)).status).toBe("void");
    const other = await createUser(db, "Ajena");
    for (const who of [other, c.tenant]) {
      const rows = await as(db, who, async (tx) => (await tx.query("select contract_id from public.contract_fees")).rows);
      expect(rows).toEqual([]);
    }
    const cards = await as(db, other, async (tx) => (await tx.query("select user_id from public.billing_cards")).rows);
    expect(cards).toEqual([]);
    await expect(as(db, c.landlord, (tx) => tx.query("select payment_method_ref from public.billing_cards"))).rejects.toThrow(/permission denied/);
    await expect(as(db, c.landlord, (tx) => tx.query("select * from public.fees_due()"))).rejects.toThrow(/permission denied/);
  });
});

describe("atajos cerrados", () => {
  it("no se puede poner una provincia inventada para no pagar", async () => {
    const c = await draft();
    await expect(as(db, c.landlord, (tx) => tx.query("update public.listings set province = 'Narnia' where id = $1", [c.listing]))).rejects.toThrow(
      /listings_province_known/,
    );
  });

  it("el Plan Casero sigue a la dirección del contrato, no a la del anuncio", async () => {
    const first = await draft({ address: "Rúa Nova 1" });
    await db.query("select public.activate_plan($1, $2, $3)", [first.landlord, first.listing, `plan-${first.listing}`]);
    const other = await draft({ address: "Rúa Nova 1", landlord: first.landlord });
    await saveCard(first.landlord);
    await db.query(`update public.contracts set terms = terms || '{"address": "Avenida de otro piso 9, 2B, 27002 Lugo"}' where id = $1`, [other.contract]);
    await send(other);
    expect((await fee(other.contract)).status).toBe("pending");
  });

  it("al borrar la cuenta se borran la tarjeta y el plan", async () => {
    const c = await draft();
    await saveCard(c.landlord);
    await db.query("select public.activate_plan($1, $2, $3)", [c.landlord, c.listing, `plan-${c.listing}`]);
    await db.query("delete from auth.users where id = $1", [c.landlord]);
    const left = await db.query<{ n: number }>(
      "select ((select count(*) from public.billing_cards where user_id = $1) + (select count(*) from public.billing_plans where user_id = $1))::int n",
      [c.landlord],
    );
    expect(left.rows[0].n).toBe(0);
  });

  it("la tarjeta de una cuenta borrada se conserva mientras quede un cargo y luego sale para borrarse", async () => {
    const c = await draft();
    await saveCard(c.landlord);
    await db.query("insert into public.billing_customers (user_id, customer_ref) values ($1, 'cus_borrar')", [c.landlord]);
    await send(c);
    await signBoth(c);
    const forgettable = async () =>
      (await db.query<{ user_id: string; customer_ref: string }>("select * from public.billing_forget_due()")).rows.filter((r) => r.user_id === c.landlord);
    expect(await forgettable()).toEqual([]); // cuenta activa
    await db.query("update public.profiles set deleted_at = now() where id = $1", [c.landlord]);
    expect(await forgettable()).toEqual([]);
    expect((await db.query("select 1 from public.billing_cards where user_id = $1", [c.landlord])).rows).toHaveLength(1);
    await result(c.contract, "paid");
    expect(await forgettable()).toEqual([{ user_id: c.landlord, customer_ref: "cus_borrar" }]);
  });

  it("declarar otra provincia no evita la tarifa si la dirección es de una comunidad con cobro", async () => {
    const c = await draft();
    await db.query("update public.listings set province = 'Madrid' where id = $1", [c.listing]);
    await expect(send(c)).rejects.toThrow(/Guarda una tarjeta/);
  });

  it("nadie lee ni escribe los clientes de pago ni la lista de borrado", async () => {
    const u = await createUser(db, "Curiosa");
    await expect(as(db, u, (tx) => tx.query("select * from public.billing_customers"))).rejects.toThrow(/permission denied/);
    await expect(as(db, u, (tx) => tx.query("select * from public.billing_forget_due()"))).rejects.toThrow(/permission denied/);
  });
});
