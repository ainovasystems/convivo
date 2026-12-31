import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { priceText } from "@/lib/listings/options";
import {
  listingRuleIssues,
  listingTags,
  MIN_STAY_MESSAGE,
  NO_CAUSE_MESSAGE,
  RENTAL_TYPE_MESSAGE,
  rulesDeadlineState,
  daysLeftText,
  TEMPORAL_NEEDS_END_MESSAGE,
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
  energyConsumption: "E",
  energyEmissions: "E",
  rentalType: "habitual",
};
const seasonal = { rentalType: "seasonal" };
const errs = (extra: Record<string, unknown>, kind: "room" | "flat" | "seeking" = "room") =>
  publishErrors(kind, listingDraftSchema.parse({ ...base, ...extra }));

describe("duración mínima de 32 días", () => {
  it("un periodo de 31 días no se publica y lo explica; 32 sí", () => {
    // Del 1 de septiembre al 2 de octubre: 31 días de diferencia.
    expect(errs({ ...seasonal, rentalTerm: "fixed", availableUntil: "2027-10-02", seasonalCause: "work" }).availableUntil).toBe(SHORT_STAY_MESSAGE);
    expect(errs({ ...seasonal, rentalTerm: "fixed", availableUntil: "2027-10-03", seasonalCause: "work" })).toEqual({});
    // También en vivienda habitual con fecha de fin.
    expect(errs({ rentalTerm: "fixed", availableUntil: "2027-10-02" }).availableUntil).toBe(SHORT_STAY_MESSAGE);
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
    expect(
      errs({ ...seeking, availableUntil: "2027-12-20", publisherType: null, publisherRole: null, rentalType: null }, "seeking"),
    ).toEqual({});
  });

  it("la estancia mínima va en días: 32 o más (vale un curso de verano)", () => {
    expect(errs({ minStayDays: 31 }).minStayDays).toBe(MIN_STAY_MESSAGE);
    expect(errs({ minStayDays: 32 })).toEqual({});
    expect(errs({ minStayDays: 45 })).toEqual({});
    expect(toListingRow("room", listingDraftSchema.parse({ ...base, minStayDays: 45 })).min_stay_days).toBe(45);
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

describe("vivienda habitual o vivienda temporal", () => {
  it("se elige al publicar una habitación o un piso", () => {
    expect(errs({ rentalType: null }).rentalType).toBe(RENTAL_TYPE_MESSAGE);
    expect(toListingRow("room", listingDraftSchema.parse(base)).rental_type).toBe("habitual");
    expect(toListingRow("seeking", listingDraftSchema.parse(base)).rental_type).toBeNull();
  });

  it("temporal: causa obligatoria, fecha de fin y de 32 días a 12 meses; si pasa de 12, se propone habitual", () => {
    expect(errs({ ...seasonal, rentalTerm: "academic_year", availableUntil: "2028-06-30" }).seasonalCause).toBe(NO_CAUSE_MESSAGE);
    expect(errs({ ...seasonal, seasonalCause: "work" }).rentalTerm).toBe(TEMPORAL_NEEDS_END_MESSAGE);
    expect(errs({ ...seasonal, rentalTerm: "fixed", availableUntil: "2028-09-02", seasonalCause: "studies" }).availableUntil).toBe(
      TEMPORAL_TOO_LONG_MESSAGE,
    );
    expect(TEMPORAL_TOO_LONG_MESSAGE).toMatch(/publícalo como vivienda habitual/);
    expect(errs({ ...seasonal, rentalTerm: "fixed", availableUntil: "2028-09-01", seasonalCause: "studies" })).toEqual({});
  });

  it("habitual: con fecha de fin o sin ella (también de más de 12 meses), y sin causa", () => {
    expect(errs({ rentalTerm: "fixed", availableUntil: "2028-03-01" })).toEqual({});
    expect(errs({ rentalTerm: "fixed", availableUntil: "2029-03-01" })).toEqual({});
    expect(errs({})).toEqual({});
    // La causa solo se guarda en un temporal.
    const d = listingDraftSchema.parse({ ...base, rentalTerm: "academic_year", availableUntil: "2028-06-30", seasonalCause: "studies" });
    expect(publishErrors("room", d)).toEqual({});
    expect(toListingRow("room", d).seasonal_cause).toBeNull();
  });

  it("en la ficha, «Alquiler temporal por…» solo en los temporales", () => {
    const row = { kind: "room" as const, rental_type: "seasonal", publisher_type: "individual", seasonal_cause: "studies" };
    expect(listingTags(row)).toEqual(["Particular", "Alquiler temporal por estudios"]);
    expect(listingTags({ ...row, publisher_type: "professional", rental_type: "habitual" })).toEqual(["Profesional"]);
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
    rental_type: "seasonal",
    rental_term: "fixed",
    available_from: "2027-09-01",
    move_in_date: null,
    available_until: "2027-09-20",
    min_stay_days: 30,
    publisher_type: null,
    publisher_role: null,
    sublet_consent_at: null,
    seasonal_cause: null,
  };
  it("dice todo lo que hay que corregir antes de reactivarlo", () => {
    expect(listingRuleIssues(row)).toEqual([PUBLISHER_TYPE_MESSAGE, PUBLISHER_ROLE_MESSAGE, NO_CAUSE_MESSAGE, SHORT_STAY_MESSAGE, MIN_STAY_MESSAGE]);
    expect(listingRuleIssues({ ...row, rental_type: null, available_until: "2028-01-01", min_stay_days: 60 })).toEqual([
      RENTAL_TYPE_MESSAGE,
      PUBLISHER_TYPE_MESSAGE,
      PUBLISHER_ROLE_MESSAGE,
    ]);
    expect(
      listingRuleIssues({ ...row, rental_type: "habitual", rental_term: "indefinite", available_until: null, min_stay_days: 90, publisher_type: "individual", publisher_role: "owner" }),
    ).toEqual([]);
  });

  it("plazo de 15 días para los publicados anteriores a las normas: cuenta atrás y, después, oculto", () => {
    const now = new Date("2026-12-03T10:00:00Z");
    expect(rulesDeadlineState(null, now)).toBeNull();
    expect(rulesDeadlineState("2026-12-18T10:00:00Z", now)).toEqual({ hidden: false, daysLeft: 15 });
    expect(rulesDeadlineState("2026-12-03T12:00:00Z", now)).toEqual({ hidden: false, daysLeft: 1 });
    expect(rulesDeadlineState("2026-12-03T09:00:00Z", now)).toEqual({ hidden: true });
    expect(daysLeftText(15)).toBe("Quedan 15 días");
    expect(daysLeftText(1)).toBe("Queda 1 día");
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
    // En A Coruña hay que poner el índice y el límite (RDL 29/2026, art. 20); Hommie no calcula ni compara el precio.
    expect(Object.keys(errs({ city: "A Coruña", monthlyRent: 2000 }))).toEqual(["referenceIndex", "rentLimit"]);
    expect(errs({ city: "A Coruña", monthlyRent: 2000, referenceIndex: "Entre 500 y 700 euros", rentLimit: 700 })).toEqual({});
  });
});

describe("datos obligatorios del anuncio", () => {
  it("el certificado energético es obligatorio en habitación y piso, no en «busco»", () => {
    expect(errs({ energyConsumption: null, energyEmissions: null })).toHaveProperty("energyConsumption");
    const seeking = { energyConsumption: null, energyEmissions: null, zones: ["Centro"], maxBudget: 300, moveInDate: "2027-09-01" };
    expect(errs(seeking, "seeking")).not.toHaveProperty("energyConsumption");
    expect(toListingRow("seeking", listingDraftSchema.parse({ ...base, largeHolder: true }))).toMatchObject({ energy_consumption: null, large_holder: false });
  });
});
