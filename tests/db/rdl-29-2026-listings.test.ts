import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { as, createTestDb, createUser, sysInsert, type Db } from "./helpers";

/**
 * RDL 29/2026, bloque 2 (anuncios): la base de datos impone la duración mínima,
 * la declaración de quien publica, el consentimiento del realquiler y la causa
 * del temporal, igual que la app (src/lib/listings/rdl.ts).
 */

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
});
afterAll(async () => {
  await db.close();
});

const BASE = `owner_id, kind, status, title, description, city, province, monthly_rent, available_from`;
const BASE_VALUES = `$1, 'room', 'active', 'Habitación luminosa en el centro',
  'Habitación exterior en piso reformado, cerca de todo y con buena convivencia.', 'Lugo', 'Lugo', 320, current_date + 10`;

async function publish(owner: string, extraCols = "", extraValues = "") {
  return as(db, owner, async (tx) => {
    const { rows } = await tx.query<{ id: string }>(
      `insert into public.listings (${BASE}${extraCols ? `, ${extraCols}` : ""}) values (${BASE_VALUES}${extraValues ? `, ${extraValues}` : ""}) returning id`,
      [owner],
    );
    return rows[0].id;
  });
}

describe("declaración de quien publica", () => {
  it("una habitación o un piso no se publica sin decir si es particular o profesional y si es el propietario", async () => {
    const owner = await createUser(db, "Rita Declara");
    await expect(publish(owner)).rejects.toThrow(/particular o como profesional/);
    await expect(publish(owner, "publisher_type", "'individual'")).rejects.toThrow(/propietario o si realquilas/);
    await expect(publish(owner, "publisher_type, publisher_role", "'freelance', 'owner'")).rejects.toThrow(/listings_publisher_type_valid/);
    // Tipo de alquiler: lo elige quien publica.
    await expect(publish(owner, "publisher_type, publisher_role", "'professional', 'owner'")).rejects.toThrow(
      /vivienda habitual o vivienda temporal/,
    );
    await expect(publish(owner, "publisher_type, publisher_role, rental_type", "'professional', 'owner', 'vacacional'")).rejects.toThrow(
      /listings_rental_type_valid/,
    );
    const id = await publish(owner, "publisher_type, publisher_role, rental_type", "'professional', 'owner', 'habitual'");
    expect(id).toBeTruthy();
    // En borrador se puede dejar a medias.
    const draft = await as(db, owner, async (tx) =>
      (await tx.query<{ id: string }>("insert into public.listings (owner_id, kind) values ($1, 'flat') returning id", [owner])).rows[0],
    );
    expect(draft.id).toBeTruthy();
  });

  it("un «busco» no lleva nada de esto", async () => {
    const owner = await createUser(db, "Sara Busca");
    await expect(
      as(db, owner, (tx) =>
        tx.query("insert into public.listings (owner_id, kind, publisher_type) values ($1, 'seeking', 'individual')", [owner]),
      ),
    ).rejects.toThrow(/listings_rdl_fields_not_seeking/);
    await expect(
      as(db, owner, (tx) => tx.query("insert into public.listings (owner_id, kind, rental_type) values ($1, 'seeking', 'habitual')", [owner])),
    ).rejects.toThrow(/listings_rdl_fields_not_seeking/);
  });
});

describe("realquiler", () => {
  it("sin la casilla del consentimiento no se publica; con ella, la fecha la pone la BD y no cambia", async () => {
    const owner = await createUser(db, "Teo Realquila");
    await expect(publish(owner, "publisher_type, publisher_role, rental_type", "'individual', 'tenant', 'habitual'")).rejects.toThrow(
      /consentimiento escrito del propietario/,
    );
    // El cliente no puede fijar la fecha: se guarda la de ahora.
    const id = await publish(owner, "publisher_type, publisher_role, rental_type, sublet_consent_at", "'individual', 'tenant', 'habitual', '2001-01-01'");
    const first = (await db.query<{ at: string }>("select sublet_consent_at::text as at from public.listings where id = $1", [id])).rows[0].at;
    expect(first.startsWith("2001")).toBe(false);

    // Volver a guardarla marcada no la cambia.
    await as(db, owner, (tx) => tx.query("update public.listings set sublet_consent_at = now() + interval '3 days' where id = $1", [id]));
    const again = (await db.query<{ at: string }>("select sublet_consent_at::text as at from public.listings where id = $1", [id])).rows[0].at;
    expect(again).toBe(first);

    // Desmarcarla con el anuncio publicado no se puede.
    await expect(
      as(db, owner, (tx) => tx.query("update public.listings set sublet_consent_at = null where id = $1", [id])),
    ).rejects.toThrow(/consentimiento escrito/);

    // Si deja de ser un realquiler, la fecha se borra.
    await as(db, owner, (tx) => tx.query("update public.listings set publisher_role = 'owner' where id = $1", [id]));
    const owned = (await db.query<{ at: string | null }>("select sublet_consent_at as at from public.listings where id = $1", [id])).rows[0];
    expect(owned.at).toBeNull();
  });
});

describe("vivienda temporal", () => {
  it("necesita fecha de fin, la causa (los tipos del contrato) y dura de 32 días a 12 meses", async () => {
    const owner = await createUser(db, "Úrsula Temporal");
    const decl = "publisher_type, publisher_role, rental_type, rental_term, available_until";
    const v = (until: string) => `'individual', 'owner', 'seasonal', 'fixed', ${until}`;
    await expect(publish(owner, decl, v("current_date + 200"))).rejects.toThrow(/necesita su causa/);
    await expect(publish(owner, `${decl}, seasonal_cause`, `${v("current_date + 200")}, 'vacaciones'`)).rejects.toThrow(
      /listings_seasonal_cause_valid/,
    );
    // Sin fecha de fin no puede ser temporal.
    await expect(
      publish(owner, "publisher_type, publisher_role, rental_type, seasonal_cause", "'individual', 'owner', 'seasonal', 'work'"),
    ).rejects.toThrow(/necesita fecha de fin/);
    // 31 días (de entrada a último día) no llegan; 32 sí.
    await expect(publish(owner, `${decl}, seasonal_cause`, `${v("current_date + 41")}, 'work'`)).rejects.toThrow(/listings_min_duration/);
    expect(await publish(owner, `${decl}, seasonal_cause`, `${v("current_date + 42")}, 'work'`)).toBeTruthy();
    // Más de 12 meses no es temporal: se propone vivienda habitual.
    await expect(
      publish(owner, `${decl}, seasonal_cause`, `${v("(current_date + 10 + interval '12 months')::date + 1")}, 'studies'`),
    ).rejects.toThrow(/como mucho 12 meses: publícalo como vivienda habitual/);
    expect(await publish(owner, `${decl}, seasonal_cause`, `${v("(current_date + 10 + interval '12 months')::date")}, 'studies'`)).toBeTruthy();
  });

  it("una vivienda habitual puede tener fecha de fin (incluso de más de 12 meses) y no lleva causa", async () => {
    const owner = await createUser(db, "Ulises Habitual");
    const decl = "publisher_type, publisher_role, rental_type, rental_term, available_until";
    expect(await publish(owner, decl, "'individual', 'owner', 'habitual', 'fixed', current_date + 100")).toBeTruthy();
    expect(
      await publish(owner, decl, "'individual', 'owner', 'habitual', 'fixed', (current_date + 10 + interval '18 months')::date"),
    ).toBeTruthy();
    expect(await publish(owner, "publisher_type, publisher_role, rental_type", "'individual', 'owner', 'habitual'")).toBeTruthy();
    await expect(
      publish(owner, `${decl}, seasonal_cause`, "'individual', 'owner', 'habitual', 'fixed', current_date + 100, 'studies'"),
    ).rejects.toThrow(/listings_cause_only_temporal/);
    // También con fecha de fin, 32 días como mínimo.
    await expect(publish(owner, decl, "'individual', 'owner', 'habitual', 'fixed', current_date + 41")).rejects.toThrow(
      /listings_min_duration/,
    );
  });

  it("un «busco» de menos de 32 días tampoco se publica", async () => {
    const owner = await createUser(db, "Vera Busca");
    await expect(
      as(db, owner, (tx) =>
        tx.query(
          `insert into public.listings (owner_id, kind, status, title, description, city, province, max_budget, zones, move_in_date, rental_term, available_until)
           values ($1, 'seeking', 'active', 'Busco habitación unas semanas', 'Busco habitación tranquila para unas semanas de trabajo en la ciudad.',
             'Lugo', 'Lugo', 300, '{Centro}', current_date + 5, 'fixed', current_date + 20)`,
          [owner],
        ),
      ),
    ).rejects.toThrow(/listings_min_duration/);
  });
});

describe("estancia mínima en días", () => {
  it("vale cualquier mínimo de 32 días o más (también un curso de verano); menos, no", async () => {
    const owner = await createUser(db, "Wanda Mínima");
    const cols = "publisher_type, publisher_role, rental_type, min_stay_days";
    await expect(publish(owner, cols, "'individual', 'owner', 'habitual', 31")).rejects.toThrow(/listings_min_stay_days/);
    expect(await publish(owner, cols, "'individual', 'owner', 'habitual', 32")).toBeTruthy();
    expect(await publish(owner, cols, "'individual', 'owner', 'habitual', 45")).toBeTruthy();
    // En borrador se puede dejar cualquier número mientras se escribe.
    const draft = await as(db, owner, async (tx) =>
      (await tx.query<{ id: string }>("insert into public.listings (owner_id, kind, min_stay_days) values ($1, 'room', 10) returning id", [owner]))
        .rows[0],
    );
    expect(draft.id).toBeTruthy();
  });
});

const LISTINGS_MIGRATION = "20261201000200_rdl_29_2026_listings.sql";
const ANSWERS_MIGRATION = "20261203000100_rdl_preliminary_answers.sql";
const applyMigration = (target: Db, file: string) =>
  target.exec(readFileSync(join(process.cwd(), "supabase/migrations", file), "utf8"));

describe("anuncios anteriores a las normas", () => {
  it("la migración pausa los de menos de 32 días o con estancia mínima de 1 mes, y deja el resto", async () => {
    // Base sin la última migración: se crean los anuncios «antiguos» y después se aplica.
    const old = await createTestDb({ skipMigrations: [LISTINGS_MIGRATION, ANSWERS_MIGRATION] });
    try {
      const owner = await createUser(old, "Xian Antiguo");
      const insert = (cols: string, values: string) =>
        sysInsert<{ id: string }>(
          old,
          `insert into public.listings (${BASE}${cols ? `, ${cols}` : ""}) values (${BASE_VALUES}${values ? `, ${values}` : ""}) returning id`,
          [owner],
        );
      const short = await insert("rental_term, available_until", "'fixed', current_date + 30");
      const month = await insert("min_stay_months", "1");
      const fine = await insert("rental_term, available_until", "'academic_year', current_date + 200");
      const plain = await insert("", "");

      await applyMigration(old, LISTINGS_MIGRATION);
      const status = async (id: string) =>
        (await old.query<{ status: string }>("select status from public.listings where id = $1", [id])).rows[0].status;
      expect(await status(short.id)).toBe("paused");
      expect(await status(month.id)).toBe("paused");
      // Sin la declaración ni la causa siguen publicados (el encargo solo pausa por la duración)…
      expect(await status(fine.id)).toBe("active");
      expect(await status(plain.id)).toBe("active");

      // …y se pueden seguir usando (p. ej., cambiar las fotos o pausarlos)…
      await as(old, owner, (tx) => tx.query("update public.listings set photos = '{}' where id = $1", [plain.id]));
      await as(old, owner, (tx) => tx.query("update public.listings set status = 'paused' where id = $1", [plain.id]));
      // …pero no reactivarse sin completar lo que falta.
      await expect(
        as(old, owner, (tx) => tx.query("update public.listings set status = 'active' where id = $1", [plain.id])),
      ).rejects.toThrow(/particular o como profesional/);
      // El pausado por la duración no se reactiva hasta corregirlo.
      await expect(
        as(old, owner, (tx) => tx.query("update public.listings set status = 'active' where id = $1", [short.id])),
      ).rejects.toThrow(/listings_min_duration|particular o como profesional/);
      await as(old, owner, (tx) =>
        tx.query(
          `update public.listings set status = 'active', rental_term = 'indefinite', available_until = null,
             publisher_type = 'individual', publisher_role = 'owner' where id = $1`,
          [short.id],
        ),
      );
      expect(await status(short.id)).toBe("active");
    } finally {
      await old.close();
    }
  });

  it("el bloque 3 clasifica los publicados, pausa los que no tienen tipo y da 15 días al resto; pasado el plazo no se ven", async () => {
    const old = await createTestDb({ skipMigrations: [LISTINGS_MIGRATION, ANSWERS_MIGRATION] });
    try {
      const owner = await createUser(old, "Yago Antiguo");
      const other = await createUser(old, "Zoe Interesada");
      const insert = async (cols: string, values: string) =>
        (
          await sysInsert<{ id: string }>(
            old,
            `insert into public.listings (${BASE}${cols ? `, ${cols}` : ""}) values (${BASE_VALUES}${values ? `, ${values}` : ""}) returning id`,
            [owner],
          )
        ).id;
      const plain = await insert("", ""); // sin fecha de fin y sin declaración
      const course = await insert("rental_term, available_until", "'academic_year', current_date + 200"); // fin sin causa
      const longStay = await insert("min_stay_months", "3");
      await applyMigration(old, LISTINGS_MIGRATION);
      const declared = await insert("publisher_type, publisher_role", "'individual', 'owner'");
      const seasonal = await insert(
        "publisher_type, publisher_role, rental_term, available_until, seasonal_cause",
        "'individual', 'owner', 'academic_year', current_date + 200, 'studies'",
      );
      await applyMigration(old, ANSWERS_MIGRATION);

      type Row = { status: string; rental_type: string | null; min_stay_days: number | null; days_left: number | null };
      const row = async (id: string) =>
        (
          await old.query<Row>(
            `select status, rental_type, min_stay_days,
                    round(extract(epoch from rules_deadline - now()) / 86400)::int as days_left
               from public.listings where id = $1`,
            [id],
          )
        ).rows[0];
      expect(await row(plain)).toMatchObject({ status: "active", rental_type: "habitual", days_left: 15 });
      expect(await row(course)).toMatchObject({ status: "paused", rental_type: null });
      expect(await row(longStay)).toMatchObject({ status: "active", min_stay_days: 90, days_left: 15 });
      expect(await row(declared)).toMatchObject({ status: "active", rental_type: "habitual", days_left: null });
      expect(await row(seasonal)).toMatchObject({ status: "active", rental_type: "seasonal", days_left: null });

      // El pausado sin tipo no se reactiva hasta elegirlo.
      await expect(
        as(old, owner, (tx) =>
          tx.query("update public.listings set status = 'active', publisher_type = 'individual', publisher_role = 'owner' where id = $1", [course]),
        ),
      ).rejects.toThrow(/vivienda habitual o vivienda temporal/);

      // El plazo no lo toca el usuario.
      await as(old, owner, (tx) => tx.query("update public.listings set rules_deadline = null where id = $1", [plain]));
      expect((await row(plain)).days_left).toBe(15);

      // Durante el plazo se ve; pasado, no (salvo para su dueño) y no admite interés.
      const visible = async (user: string | null) =>
        as(old, user, async (tx) => (await tx.query("select 1 from public.listings where id = $1", [plain])).rows.length);
      expect(await visible(null)).toBe(1);
      await old.query("update public.listings set rules_deadline = now() - interval '1 minute' where id = $1", [plain]);
      expect(await visible(null)).toBe(0);
      expect(await visible(other)).toBe(0);
      expect(await visible(owner)).toBe(1);
      await expect(
        as(old, other, (tx) =>
          tx.query("insert into public.interests (listing_id, from_user, message) values ($1, $2, $3)", [
            plain,
            other,
            "Hola, me interesa mucho la habitación, ¿sigue libre para el mes que viene?",
          ]),
        ),
      ).rejects.toThrow(/no está disponible ahora mismo/);

      // Su dueño recibe un aviso que pide completarlo, con el motivo.
      type Notice = { kind: string; title: string; body: string; url: string; needs_action: boolean; pending: boolean };
      const notices = async () =>
        as(old, owner, async (tx) => (await tx.query<Notice>("select * from public.my_notifications()")).rows);
      const hidden = (await notices()).filter((n) => n.kind === "listing_hidden");
      expect(hidden).toHaveLength(1);
      expect(hidden[0]).toMatchObject({ url: `/publicar/${plain}?paso=datos`, needs_action: true, pending: true });
      expect(hidden[0].body).toMatch(/particular o como profesional/);
      expect((await notices()).filter((n) => n.kind === "listing_hidden")).toHaveLength(1); // no se repite

      // Al completarlo vuelve a verse y el aviso queda atendido.
      await as(old, owner, (tx) =>
        tx.query("update public.listings set publisher_type = 'individual', publisher_role = 'owner' where id = $1", [plain]),
      );
      expect((await row(plain)).days_left).toBeNull();
      expect(await visible(null)).toBe(1);
      expect((await notices()).find((n) => n.kind === "listing_hidden")?.pending).toBe(false);
    } finally {
      await old.close();
    }
  });
});
