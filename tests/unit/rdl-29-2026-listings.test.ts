import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { priceText } from "@/lib/listings/options";
import {
  listingRuleIssues,
  listingTags,
  MIN_STAY_MESSAGE,
  NO_CAUSE_MESSAGE,
  PUBLISHER_ROLE_MESSAGE,
  PUBLISHER_TYPE_MESSAGE,
  SHORT_STAY_MESSAGE,
  SUBLET_CONSENT_MESSAGE,
  TEMPORAL_TOO_LONG_MESSAGE,
  type ListingRuleRow,
} from "@/lib/listings/rdl";
import { dateErrors, listingDraftSchema, publishErrors, toListingRow } from "@/lib/listings/schema";
import { isTensionedZone, TENSIONED_ZONE_NOTICES } from "@/lib/listings/tensioned-zones";

const base = {
  title: "Habitación luminosa en el centro",
  description: "Habitación exterior en piso reformado, cerca de todo y con buena convivencia.",
  city: "Lugo",
  monthlyRent: 320,
  availableFrom: "2027-09-01",
  publisherType: "individual",
  publisherRole: "owner",
};
const errs = (extra: Record<string, unknown>, kind: "room" | "flat" | "seeking" = "room") =>
  publishErrors(kind, listingDraftSchema.parse({ ...base, ...extra }));

describe("duración mínima de 32 días", () => {
  it("un periodo de 31 días no se publica y lo explica; 32 sí", () => {
    // Del 1 de septiembre al 2 de octubre: 31 días de diferencia.
    expect(errs({ rentalTerm: "fixed", availableUntil: "2027-10-02", seasonalCause: "work" }).availableUntil).toBe(SHORT_STAY_MESSAGE);
    expect(errs({ rentalTerm: "fixed", availableUntil: "2027-10-03", seasonalCause: "work" })).toEqual({});
    expect(SHORT_STAY_MESSAGE).toMatch(/solo para alquileres de más de 31 días/);
  });

  it("se marca mientras se escribe (aviso en vivo del asistente)", () => {
    const d = listingDraftSchema.parse({ ...base, rentalTerm: "fixed", availableUntil: "2027-09-15" });
    expect(dateErrors("room", d).availableUntil).toBe(SHORT_STAY_MESSAGE);
  });

  it("vale también para los «busco»", () => {
    const seeking = { maxBudget: 300, zones: ["Centro"], moveInDate: "2027-09-01", rentalTerm: "fixed", availableUntil: "2027-09-20" };
    expect(errs(seeking, "seeking").availableUntil).toBe(SHORT_STAY_MESSAGE);
    // Y un «busco» no tiene que declarar nada de quien ofrece vivienda.
    expect(errs({ ...seeking, availableUntil: "2027-12-20", publisherType: null, publisherRole: null }, "seeking")).toEqual({});
  });

  it("la estancia mínima de 1 mes no vale (puede ser de 28 a 31 días)", () => {
    expect(errs({ minStayMonths: 1 }).minStayMonths).toBe(MIN_STAY_MESSAGE);
    expect(errs({ minStayMonths: 2 })).toEqual({});
  });

  it("el precio es siempre mensual: no hay precio por noche ni por semana", () => {
    expect(priceText({ kind: "room", monthly_rent: 300, max_budget: null })).toMatch(/\/mes$/);
    expect(priceText({ kind: "seeking", monthly_rent: null, max_budget: 300 })).toMatch(/\/mes$/);
    // Ningún texto de la app habla de precio por noche, por semana ni de alquiler por días.
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const f of readdirSync(dir)) {
        const p = join(dir, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(f)) files.push(p);
      }
    };
    walk(join(process.cwd(), "src"));
    for (const f of files) {
      expect(readFileSync(f, "utf8"), f).not.toMatch(/€\s*\/\s*(noche|semana|día)|por noche|precio por semana|price_per_night|nightly/i);
    }
  });
});

describe("anuncio temporal", () => {
  it("exige la causa y dura como mucho 12 meses", () => {
    expect(errs({ rentalTerm: "academic_year", availableUntil: "2028-06-30" }).seasonalCause).toBe(NO_CAUSE_MESSAGE);
    expect(errs({ rentalTerm: "fixed", availableUntil: "2028-09-02", seasonalCause: "studies" }).availableUntil).toBe(TEMPORAL_TOO_LONG_MESSAGE);
    expect(errs({ rentalTerm: "fixed", availableUntil: "2028-09-01", seasonalCause: "studies" })).toEqual({});
    // Sin fecha de fin no hay causa que elegir, y la causa no se guarda.
    const d = listingDraftSchema.parse({ ...base, seasonalCause: "studies" });
    expect(publishErrors("room", d)).toEqual({});
    expect(toListingRow("room", d).seasonal_cause).toBeNull();
  });

  it("en la ficha solo se ve el tipo de causa", () => {
    const row = { kind: "room" as const, rental_term: "academic_year" as const, publisher_type: "individual", seasonal_cause: "studies" };
    expect(listingTags(row)).toEqual(["Particular", "Alquiler temporal por estudios"]);
    expect(listingTags({ ...row, publisher_type: "professional", rental_term: "indefinite" })).toEqual(["Profesional"]);
    expect(listingTags({ ...row, kind: "seeking" })).toEqual([]);
  });
});

describe("particular o profesional y realquiler", () => {
  it("la declaración es obligatoria y el realquiler exige la casilla", () => {
    const e = errs({ publisherType: null, publisherRole: null });
    expect(e.publisherType).toBe(PUBLISHER_TYPE_MESSAGE);
    expect(e.publisherRole).toBe(PUBLISHER_ROLE_MESSAGE);
    expect(errs({ publisherRole: "tenant" }).subletConsent).toBe(SUBLET_CONSENT_MESSAGE);
    expect(errs({ publisherRole: "tenant", subletConsent: true })).toEqual({});
  });

  it("la casilla solo se guarda en un realquiler (la fecha la fija la BD)", () => {
    const tenant = toListingRow("room", listingDraftSchema.parse({ ...base, publisherRole: "tenant", subletConsent: true }));
    expect(tenant.sublet_consent_at).not.toBeNull();
    const owner = toListingRow("room", listingDraftSchema.parse({ ...base, subletConsent: true }));
    expect(owner.sublet_consent_at).toBeNull();
    const seeking = toListingRow("seeking", listingDraftSchema.parse(base));
    expect([seeking.publisher_type, seeking.publisher_role, seeking.seasonal_cause]).toEqual([null, null, null]);
  });
});

describe("anuncios guardados que no cumplen", () => {
  const row: ListingRuleRow = {
    kind: "room",
    rental_term: "fixed",
    available_from: "2027-09-01",
    move_in_date: null,
    available_until: "2027-09-20",
    min_stay_months: 1,
    publisher_type: null,
    publisher_role: null,
    sublet_consent_at: null,
    seasonal_cause: null,
  };
  it("dice todo lo que hay que corregir antes de reactivarlo", () => {
    expect(listingRuleIssues(row)).toEqual([SHORT_STAY_MESSAGE, MIN_STAY_MESSAGE, PUBLISHER_TYPE_MESSAGE, PUBLISHER_ROLE_MESSAGE, NO_CAUSE_MESSAGE]);
    expect(
      listingRuleIssues({ ...row, rental_term: "indefinite", available_until: null, min_stay_months: 3, publisher_type: "individual", publisher_role: "owner" }),
    ).toEqual([]);
  });
});

describe("zona tensionada", () => {
  it("avisa en Santiago y A Coruña (como se escriban), nunca en Lugo", () => {
    for (const city of ["A Coruña", "La Coruña", "coruña", "Santiago de Compostela", "Santiago"]) expect(isTensionedZone(city), city).toBe(true);
    for (const city of ["Lugo", "Ourense", "Madrid", "", null]) expect(isTensionedZone(city), String(city)).toBe(false);
  });

  it("solo informa, con el texto acordado", () => {
    expect(TENSIONED_ZONE_NOTICES.listing).toBe(
      "Esta zona está declarada tensionada y puede haber un límite al precio del alquiler. Compruébalo antes de publicar.",
    );
    // Publicar en A Coruña no tiene ningún error por la zona.
    expect(errs({ city: "A Coruña", monthlyRent: 2000 })).toEqual({});
  });
});
