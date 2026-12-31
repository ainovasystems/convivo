import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { findDiscriminatoryTerms } from "@/lib/listings/discrimination";
import { safeNextPath } from "@/lib/validation/auth";

import { createActiveListing } from "./fixtures";
import { as, createTestDb, createUser, type Db } from "./helpers";

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
});
afterAll(async () => {
  await db.close();
});

const sqlSays = async (text: string) =>
  (await db.query<{ v: boolean }>("select private.is_discriminatory($1) as v", [text])).rows[0].v;

describe("filtros de texto en la base de datos", () => {
  it("el filtro anti-discriminación dice lo mismo que el de la web", async () => {
    const prefixes = ["Busco gente, solo ", "Piso luminoso. No ", "Abstenerse ", "No se admiten ", "Sólo para personas ", "Aquí hablamos ", "Cerca del barrio "];
    const words = ["españoles", "Extranjeros", "GITANOS", "chinos", "de raza blanca", "con discapacidad", "en silla de ruedas", "chicas", "estudiantes", "fumadores", "chino", "español"];
    const texts = [...prefixes.flatMap((p) => words.map((w) => p + w)), "Nacionalidad española", "latinos abstenerse", "¡SOLO   Europeos!", "perro de raza pequeña"];
    let blocked = 0;
    for (const t of texts) {
      const web = findDiscriminatoryTerms(t).length > 0;
      blocked += Number(web);
      expect([t, await sqlSays(t)]).toEqual([t, web]);
    }
    expect(blocked).toBeGreaterThan(20);
  });

  it("no se puede publicar ni cambiar por la API un anuncio discriminatorio o con teléfono", async () => {
    const owner = await createUser(db, "Dueña Filtro");
    const { id } = await createActiveListing(db, owner);
    const set = (col: string, v: string) => as(db, owner, (tx) => tx.query(`update public.listings set ${col} = $2 where id = $1`, [id, v]));
    await expect(set("description", "Habitación amplia y con luz. No extranjeros, por favor.")).rejects.toThrow(/origen/);
    await expect(set("description", "Habitación amplia y con luz. Llámame al 600 123 456.")).rejects.toThrow(/datos personales/);
    await set("description", "Habitación amplia y con mucha luz, cerca del campus.");
    await expect(
      as(db, owner, (tx) => tx.query("update public.profiles set bio = 'escribe a ana@example.com' where id = $1", [owner])),
    ).rejects.toThrow(/datos personales/);
  });
});

describe("anuncios, denuncias y redirecciones", () => {
  it("la fecha de alta la pone la base de datos", async () => {
    const owner = await createUser(db, "Dueña Fecha");
    const row = await as(db, owner, async (tx) =>
      (await tx.query<{ ok: boolean }>(
        "insert into public.listings (owner_id, kind, created_at, published_at) values ($1, 'room', '2099-01-01', '2099-01-01') returning (created_at < now() + interval '1 minute' and published_at is null) as ok",
        [owner],
      )).rows[0]);
    expect(row.ok).toBe(true);
  });

  it("las denuncias sin cuenta tienen tope aunque cambien las huellas", async () => {
    const owner = await createUser(db, "Dueña Denuncia");
    const { id } = await createActiveListing(db, owner);
    const send = (n: number) =>
      as(db, null, (tx) => tx.query(
        "select public.submit_legal_notice('listing', $1, 'https://hommie.es/anuncios/x', 'other_illegal', $2, 'Persona Prueba', 'spam@example.com', true, $3, $3)",
        [id, "Explicación suficientemente larga para la prueba.", n.toString(16).padStart(64, "0")],
      ));
    for (let i = 0; i < 10; i++) await send(i);
    await expect(send(99)).rejects.toThrow(/muchas notificaciones/);
  });

  it("safeNextPath no admite tabuladores ni saltos de línea (acababan en otra web)", () => {
    for (const bad of ["/\t/evil.example", "/\n/evil.example", "//evil.example", "/\\evil.example"]) {
      expect(safeNextPath(bad)).toBe("/");
    }
    expect(safeNextPath("/perfil?x=1")).toBe("/perfil?x=1");
  });
});

describe("Storage", () => {
  const put = (user: string | null, bucket: string, name: string) =>
    as(db, user, (tx) => tx.query("insert into storage.objects (bucket_id, name) values ($1, $2)", [bucket, name]));

  it("nadie lista los ficheros de otra persona", async () => {
    const a = await createUser(db, "Ana Fotos");
    const b = await createUser(db, "Berta Fotos");
    await put(a, "listing-photos", `${a}/x/1.webp`);
    await put(a, "avatars", `${a}/avatar.webp`);
    const seen = (u: string | null) => as(db, u, async (tx) => (await tx.query("select 1 from storage.objects")).rows.length);
    expect(await seen(a)).toBe(2);
    expect(await seen(b)).toBe(0);
    expect(await seen(null)).toBe(0);
  });

  it("tope de ficheros por carpeta", async () => {
    const a = await createUser(db, "Ana Tope");
    for (let i = 0; i < 20; i++) await put(a, "avatars", `${a}/${i}.webp`);
    await expect(put(a, "avatars", `${a}/21.webp`)).rejects.toThrow(/row-level security/);
  });
});
