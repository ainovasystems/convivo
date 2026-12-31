import { describe, expect, it } from "vitest";

import { findDiscriminatoryTerms, hasGenderRestriction, normalizeForMatching } from "@/lib/listings/discrimination";
import { listingDraftSchema, publishErrors } from "@/lib/listings/schema";

describe("normalización", () => {
  it("quita mayúsculas, tildes, signos y espacios de más", () => {
    expect(normalizeForMatching("  ¡SÓLO   Españoles!! ")).toBe("solo espanoles");
  });
});

describe("expresiones discriminatorias", () => {
  it.each([
    "Solo españoles",
    "SÓLO ESPAÑOLES, gracias",
    "Habitación para gente nacional únicamente: solo nacionales",
    "Preferiblemente españolas",
    "solo para chicos españoles",
    "No extranjeros",
    "sin inmigrantes, por favor",
    "Abstenerse gitanos",
    "Extranjeros abstenerse",
    "No se admiten musulmanes",
    "solo cristianos practicantes",
    "No latinos ni árabes",
    "nada de moros",
    "Se requiere nacionalidad española",
    "no gays",
    "Sólo   católicos",
    // RDL 29/2026 (bloque 2): raza o etnia y discapacidad.
    "Solo personas de raza blanca",
    "Abstenerse etnia gitana",
    "No se admiten personas con discapacidad",
    "No discapacitados",
    "nada de minusválidos",
    "Abstenerse personas en silla de ruedas",
    "Solo gente sin discapacidad",
    "No se aceptan personas con movilidad reducida",
  ])("rechaza «%s»", (text) => {
    expect(findDiscriminatoryTerms(text)).not.toEqual([]);
  });

  it.each([
    "Piso tranquilo, no fumadores y sin mascotas",
    "Solo estudiantes o jóvenes profesionales",
    "En casa hablamos español y gallego",
    "Busco compañero español o extranjero, me da igual",
    "Bienvenidas personas de cualquier nacionalidad",
    "Muy cerca del barrio chino y de la Plaza de España",
    "Cocina con encimera negra y suelos de madera",
    "No hay problema con extranjeros ni con mascotas",
    "Solo chicas",
    "Ideal para Erasmus e internacionales",
    // No bloquea por sexo, edad ni situación laboral o familiar (va al abogado).
    "Solo chicos",
    "Solo estudiantes",
    "Solo trabajadores con contrato",
    "No se admiten niños",
    "Preferiblemente menores de 30 años",
    "Sin parejas",
    // Ni frases neutras con esas palabras.
    "Se admiten perros de raza pequeña",
    "Piso accesible: apto para silla de ruedas y personas con movilidad reducida",
    "Edificio con ascensor, sin barreras",
  ])("no se queja de «%s»", (text) => {
    expect(findDiscriminatoryTerms(text)).toEqual([]);
  });
});

describe("al publicar", () => {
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

  it("bloquea título, descripción o zonas discriminatorios con un mensaje claro", () => {
    const e = publishErrors("room", listingDraftSchema.parse({ ...base, description: `${base.description} Solo españoles.` }));
    expect(e.description).toMatch(/No se pueden poner requisitos por origen.*«Solo españoles»/);
    expect(publishErrors("room", listingDraftSchema.parse({ ...base, title: "Habitación, no extranjeros" })).title).toBeDefined();
    const seeking = listingDraftSchema.parse({ ...base, zones: ["Centro", "sin inmigrantes"], maxBudget: 300, moveInDate: "2027-09-01" });
    expect(publishErrors("seeking", seeking).zones).toBeDefined();
    expect(publishErrors("room", listingDraftSchema.parse(base))).toEqual({});
  });

  it("«solo chicas» o «solo chicos» está permitido en todos los tipos", () => {
    for (const extra of ["Solo chicas.", "Habitación solo para chicos", "Mujeres únicamente"]) {
      const d = listingDraftSchema.parse({ ...base, description: `${base.description} ${extra}` });
      expect(hasGenderRestriction(d.description)).toBe(true);
      for (const kind of ["room", "flat"] as const) expect(publishErrors(kind, d)).toEqual({});
    }
  });
});
