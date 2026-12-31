import { describe, expect, it } from "vitest";

import { contractAvailability, GALICIA_PROVINCES, isGalicia } from "@/lib/contracts/availability";
import { isValidSpanishId, normalizeIdNumber, partyDetailsSchema } from "@/lib/contracts/parties";
import {
  CONTRACT_KINDS,
  FORBIDDEN_CLAUSE_MESSAGES,
  FREE_CLAUSE_HINT,
  NO_CAUSE_MESSAGE,
  TEMPLATE_VERSION,
  TEMPLATE_REVIEWED_ON,
  addMonths,
  contractKindErrors,
  contractTermsSchema,
  currentKind,
  guaranteeMax,
  suggestedKind,
} from "@/lib/contracts/schema";
import { CAUSE_PROOF_PHRASE, contractToText, DRAFT_NOTICE, hasPendingGaps, renderContract, textToBlocks } from "@/lib/contracts/templates";
import { maskText } from "@/lib/monitoring/sentry-options";

const base = contractTermsSchema.parse({
  landlord_name: "Ana Casera López",
  tenant_name: "Bruno Inquilino Pérez",
  address: "Rúa da Raíña 12, 2º B, 27001 Lugo",
  monthly_rent: 320,
  payment_day: 5,
  start_date: "2027-09-01",
  end_date: "2028-06-30",
  energy_consumption: "E",
  energy_emissions: "D",
});
const landlord = { id_number: "12345678Z", address: "Rúa Nova 3, 1º, 27001 Lugo", email: "ana@example.com" };
const tenant = { id_number: "X1234567L", address: "Calle Mayor 5, 3º A, 28013 Madrid", email: "bruno@example.com" };
const meta = { city: "Lugo", contractId: "c1", landlordId: "l1", tenantId: "t1", landlord, tenant };
const seasonal = { ...base, seasonal_cause: "studies" as const, seasonal_reason: "" };

describe("plantillas de contrato (RDL 29/2026)", () => {
  it("son deterministas y llevan el aviso de borrador, las partes con DNI/NIE, domicilio y email, y las condiciones", () => {
    const text = contractToText(renderContract("room_habitual", base, meta));
    expect(contractToText(renderContract("room_habitual", base, meta))).toBe(text);
    expect(text).toContain(DRAFT_NOTICE);
    expect(DRAFT_NOTICE).toMatch(/PENDIENTE DE REVISIÓN DEL ABOGADO/);
    expect(text).toMatch(/Ana Casera López, con DNI\/NIE 12345678Z, con domicilio a efectos de notificaciones en Rúa Nova 3, 1º, 27001 Lugo y correo electrónico ana@example.com/);
    expect(text).toMatch(/Bruno Inquilino Pérez, con DNI\/NIE X1234567L/);
    expect(text).toMatch(/320\s€ al mes/);
    expect(text).toContain("1 de septiembre de 2027");
    // Sin la línea en blanco ni notas internas para el abogado.
    expect(text).not.toMatch(/_{5,}/);
    expect(text).not.toMatch(/\[Revisar/);
    expect(hasPendingGaps(text)).toBe(false);
  });

  it("cuatro plantillas: habitual o temporal, piso o habitación; se rigen por la LAU, lo pactado y, supletoriamente, el Código Civil", () => {
    expect([...CONTRACT_KINDS].sort()).toEqual(["flat_habitual", "flat_seasonal", "room_habitual", "room_seasonal"]);
    for (const kind of CONTRACT_KINDS) {
      const text = contractToText(renderContract(kind, seasonal, meta));
      const regime = kind.endsWith("seasonal") ? "temporal" : "habitual";
      expect(text).toContain(`Es un arrendamiento de vivienda ${regime} (Ley 29/1994, de 24 de noviembre, de Arrendamientos Urbanos, en adelante LAU).`);
      expect(text).toContain(
        "Este contrato se rige por la LAU, por lo pactado por las partes dentro de sus límites y, supletoriamente, por el Código Civil.",
      );
      expect(text).toContain(`Plantilla ${TEMPLATE_VERSION}`);
      // Ya no hay habitación por el Código Civil ni temporada como «uso distinto del de vivienda».
      expect(text).not.toMatch(/1542|uso distinto del de vivienda|Título III/);
      // Cada plantilla muestra su fecha de revisión.
      expect(TEMPLATE_REVIEWED_ON[kind]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(text).toMatch(/revisada el \d+ de \w+ de \d{4}/);
    }
    expect(contractToText(renderContract("flat_habitual", base, meta))).toContain("cinco años");
  });

  it("el temporal no lleva ningún documento: el Anexo I dice solo la causa, la ciudad y que se acredita con justificante", () => {
    const s = contractToText(renderContract("flat_seasonal", seasonal, meta));
    expect(s).toContain("CONTRATO DE ARRENDAMIENTO DE VIVIENDA TEMPORAL");
    expect(s).toContain("ANEXO I. CAUSA DEL ARRENDAMIENTO TEMPORAL");
    expect(s).toContain("Causa: estudios en Lugo; acreditada con justificante entregado al arrendador.");
    expect(s).toContain(CAUSE_PROOF_PHRASE);
    expect(s).not.toMatch(/SHA-256\) del documento|se adjunta|En concreto/);
    // Tratamiento médico: solo el tipo, nunca un detalle.
    const medical = contractToText(renderContract("room_seasonal", { ...seasonal, seasonal_cause: "medical", seasonal_reason: "oncología" }, meta));
    expect(medical).toContain("Causa: tratamiento médico en Lugo; acreditada con justificante entregado al arrendador.");
    expect(medical).toContain("consiente expresamente");
    expect(s).not.toContain("consiente expresamente");
    expect(medical).not.toContain("oncología");
    expect(medical).toContain("HABITACIÓN COMO VIVIENDA TEMPORAL");
    // «Otra»: lleva el detalle, en pocas palabras.
    const other = contractToText(renderContract("flat_seasonal", { ...seasonal, seasonal_cause: "other", seasonal_reason: "traslado por oposiciones" }, meta));
    expect(other).toContain("Causa: otra (traslado por oposiciones) en Lugo;");
    // Un habitual no lleva anexo de causa.
    expect(contractToText(renderContract("flat_habitual", base, meta))).not.toContain("CAUSA DEL ARRENDAMIENTO");
  });

  it("recomienda el burofax para lo importante (no renovar, desistir o reclamar)", () => {
    const s = contractToText(renderContract("flat_habitual", base, meta));
    expect(s).toMatch(/NOTIFICACIONES/);
    expect(s).toMatch(/no renovar el contrato, desistir de él o reclamar una cantidad, se recomienda el burofax/);
  });

  it("fianza de una mensualidad y garantía adicional en cláusula aparte, que nunca se llama fianza", () => {
    const without = contractToText(renderContract("flat_habitual", base, meta));
    expect(without).toMatch(/320\s€ en concepto de fianza, equivalente a una mensualidad/);
    expect(without).not.toMatch(/Garantía adicional/i);
    const t = contractTermsSchema.parse({ ...base, additional_guarantee: 640 });
    const withG = contractToText(renderContract("flat_habitual", t, meta));
    expect(withG).toMatch(/GARANTÍA ADICIONAL/);
    expect(withG).toMatch(/640\s€ como garantía adicional/);
    expect(withG).toContain("Esta garantía adicional no es fianza");
    // Se devuelve con el mismo plazo y la misma liquidación que la fianza.
    expect(withG).toContain("Se devolverá en el mismo plazo que la fianza, un mes desde la entrega de llaves, y con la misma liquidación");
    expect(withG).not.toMatch(/640\s€ en concepto de fianza/);
    // Ni seguro de impago ni gastos de gestión o formalización para el inquilino.
    expect(withG).not.toMatch(/seguro/i);
    expect(withG).toContain("gastos de gestión inmobiliaria y de formalización del contrato, si los hubiera, son a cargo de la parte arrendadora");
  });

  it("sin los datos de una parte o sin la causa, la vista previa marca el hueco y no se puede enviar", () => {
    const text = contractToText(renderContract("flat_seasonal", { ...seasonal, seasonal_cause: "" }, { ...meta, tenant: null }));
    expect(text).toContain("[falta el DNI/NIE o pasaporte]");
    expect(text).toContain("Causa: [falta la causa] en Lugo");
    expect(hasPendingGaps(text)).toBe(true);
  });

  it("los bloques se separan por línea en blanco y el primero es el título", () => {
    const blocks = textToBlocks(contractToText(renderContract("room_habitual", base, meta)));
    expect(blocks[0]).toBe("CONTRATO DE ARRENDAMIENTO DE HABITACIÓN COMO VIVIENDA HABITUAL");
  });
});

describe("DNI/NIE de las partes", () => {
  it("valida DNI y NIE con su letra de control y los normaliza", () => {
    expect(isValidSpanishId("12345678Z")).toBe(true);
    expect(isValidSpanishId("12.345.678-z")).toBe(true);
    expect(isValidSpanishId("X1234567L")).toBe(true);
    expect(isValidSpanishId("Y1234567X")).toBe(true);
    expect(isValidSpanishId("12345678A")).toBe(false);
    expect(isValidSpanishId("1234567Z")).toBe(false);
    expect(isValidSpanishId("A1234567L")).toBe(false);
    expect(normalizeIdNumber(" x-1234567-l ")).toBe("X1234567L");
  });

  it("exige DNI/NIE, domicilio y email válidos", () => {
    expect(partyDetailsSchema.safeParse(landlord).success).toBe(true);
    const bad = partyDetailsSchema.safeParse({ id_number: "12345678A", address: "corto", email: "no" });
    expect(bad.success).toBe(false);
    if (!bad.success) expect(bad.error.issues.map((i) => i.path[0]).sort()).toEqual(["address", "email", "id_number"]);
  });

  it("Sentry tapa los DNI y NIE", () => {
    expect(maskText("falló con 12345678Z y X-1234567-L")).toBe("falló con [documento] y [documento]");
  });
});

describe("disponibilidad del contrato de habitación (solo Galicia)", () => {
  it("las cuatro provincias gallegas lo permiten", () => {
    expect([...GALICIA_PROVINCES]).toEqual(["A Coruña", "Lugo", "Ourense", "Pontevedra"]);
    for (const p of GALICIA_PROVINCES) {
      expect(isGalicia(p)).toBe(true);
      expect(contractAvailability("room", p).available).toBe(true);
    }
  });

  it("fuera de Galicia (o sin provincia) no hay contrato de habitación, y el aviso dice que la estancia y las reseñas siguen igual", () => {
    for (const p of ["Madrid", "Asturias", "León", null, undefined]) {
      const a = contractAvailability("room", p);
      expect(a.available).toBe(false);
      if (!a.available) expect(a.message).toMatch(/todavía no está disponible fuera de Galicia[\s\S]*estancia[\s\S]*reseñas funcionan igual/);
    }
  });

  it("en Navarra y Cataluña el aviso menciona el cambio de regulación", () => {
    for (const p of ["Navarra", "Barcelona", "Girona", "Lleida", "Tarragona"]) {
      const a = contractAvailability("room", p);
      expect(a.available === false && a.message).toMatch(/regulación del alquiler de habitaciones.*ha cambiado/);
    }
    const madrid = contractAvailability("room", "Madrid");
    expect(madrid.available === false && madrid.message).not.toMatch(/ha cambiado/);
  });

  it("los pisos enteros no dependen de la provincia", () => {
    expect(contractAvailability("flat", "Madrid").available).toBe(true);
    expect(contractAvailability("flat", null).available).toBe(true);
  });
});

describe("condiciones", () => {
  it("la fianza es siempre una mensualidad, aunque se mande otra cifra", () => {
    expect(contractTermsSchema.parse({ ...base, deposit: 999 }).deposit).toBe(320);
    expect(contractTermsSchema.parse({ ...base, monthly_rent: 450 }).deposit).toBe(450);
  });

  it("garantía adicional: como mucho 1 mensualidad en temporal y 2 en habitual; si se pasa, no se envía", () => {
    expect(guaranteeMax("flat_seasonal", 320)).toBe(320);
    expect(guaranteeMax("room_habitual", 320)).toBe(640);
    const g = (n: number) => contractTermsSchema.parse({ ...seasonal, additional_guarantee: n });
    expect(contractKindErrors("flat_seasonal", g(320))).toEqual({});
    expect(contractKindErrors("flat_seasonal", g(321))).toHaveProperty("additional_guarantee");
    expect(contractKindErrors("flat_habitual", g(640))).toEqual({});
    expect(contractKindErrors("room_habitual", g(641))).toHaveProperty("additional_guarantee");
    expect(contractKindErrors("room_habitual", g(641)).additional_guarantee).not.toMatch(/fianza/i);
  });

  it("el temporal exige causa (si no, sugiere habitual), detalle solo en «Otra», fecha de fin y una duración de más de 31 días y hasta 12 meses", () => {
    const t = contractTermsSchema.parse({ ...base, end_date: "" });
    expect(contractKindErrors("flat_seasonal", t)).toMatchObject({ end_date: expect.any(String), seasonal_cause: NO_CAUSE_MESSAGE });
    const other = contractTermsSchema.parse({ ...seasonal, seasonal_cause: "other" });
    expect(contractKindErrors("flat_seasonal", other)).toHaveProperty("seasonal_reason");
    expect(contractKindErrors("flat_seasonal", contractTermsSchema.parse({ ...seasonal, seasonal_cause: "medical" }))).toEqual({});
    expect(NO_CAUSE_MESSAGE).toMatch(/vivienda habitual/);
    expect(contractKindErrors("room_habitual", t)).toEqual({});
    const dur = (end: string) => contractKindErrors("room_seasonal", contractTermsSchema.parse({ ...seasonal, start_date: "2027-09-01", end_date: end }));
    expect(dur("2027-10-02")).toHaveProperty("end_date"); // 31 días: no basta
    expect(dur("2027-10-03")).toEqual({}); // 32 días
    expect(dur("2028-09-01")).toEqual({}); // 12 meses justos
    expect(dur("2028-09-02")).toHaveProperty("end_date");
    expect(addMonths("2028-02-29", 12)).toBe("2029-02-28");
  });

  it("las cláusulas libres no pueden exigir seguro de impago ni cobrar gastos de gestión o formalización, y el aviso dice por qué", () => {
    const cases: [string, string][] = [
      ["El inquilino contratará un seguro de impago.", FORBIDDEN_CLAUSE_MESSAGES.insurance],
      ["Los gastos de formalización los paga el arrendatario", FORBIDDEN_CLAUSE_MESSAGES.fees],
      ["Honorarios de gestión: 200 €", FORBIDDEN_CLAUSE_MESSAGES.fees],
    ];
    for (const [extra_clauses, message] of cases) {
      const r = contractTermsSchema.safeParse({ ...base, extra_clauses });
      expect(r.success).toBe(false);
      if (!r.success) expect(r.error.issues[0].message).toBe(message);
    }
    expect(FORBIDDEN_CLAUSE_MESSAGES.fees).toContain("no permitido por el art. 20 LAU");
    expect(contractTermsSchema.safeParse({ ...base, house_rules: "No fumar dentro de casa." }).success).toBe(true);
  });

  it("nada da a entender que un contrato es legal por pasar el filtro", () => {
    expect(FREE_CLAUSE_HINT).toMatch(/no significa que sea legal/);
    for (const m of Object.values(FORBIDDEN_CLAUSE_MESSAGES)) expect(m).not.toMatch(/es legal|válido|cumple la ley/i);
  });

  it("valida fechas y nombres", () => {
    expect(contractTermsSchema.safeParse({ ...base, end_date: "2027-08-01" }).success).toBe(false);
    expect(contractTermsSchema.safeParse({ ...base, tenant_name: "ana casera lópez" }).success).toBe(false);
  });

  it("sugiere el tipo según el anuncio, y un borrador antiguo de habitación pasa a los tipos nuevos", () => {
    expect(suggestedKind("room", "academic_year")).toBe("room_seasonal");
    expect(suggestedKind("room", "indefinite")).toBe("room_habitual");
    expect(suggestedKind("flat", "indefinite")).toBe("flat_habitual");
    expect(suggestedKind("flat", "academic_year")).toBe("flat_seasonal");
    // Con el tipo que eligió quien publica, manda ese (una vivienda habitual puede tener fecha de fin).
    expect(suggestedKind("room", "academic_year", "habitual")).toBe("room_habitual");
    expect(suggestedKind("flat", "fixed", "seasonal")).toBe("flat_seasonal");
    expect(currentKind("room", "room")).toBe("room_habitual");
    expect(currentKind("flat_seasonal", "flat")).toBe("flat_seasonal");
  });
});

describe("auditoría legal: cláusulas del contrato", () => {
  const render = (kind: (typeof CONTRACT_KINDS)[number], terms: typeof base) => contractToText(renderContract(kind, terms, meta));

  it("temporal: las pequeñas reparaciones son del casero y el inquilino puede desistir al mes con 10 días", () => {
    const s = render("flat_seasonal", seasonal);
    expect(s).toContain("las pequeñas reparaciones que exija el desgaste por el uso ordinario (artículo 21 bis");
    expect(s).not.toContain("se hará cargo de las pequeñas reparaciones");
    expect(s).toContain("al menos un mes desde su formalización, avisando con una antelación mínima de diez días");
    expect(render("flat_habitual", base)).toContain("se hará cargo de las pequeñas reparaciones");
  });

  it("habitual: cinco años, siete si alquila una sociedad identificada con su NIF, y con la fecha pactada", () => {
    expect(render("flat_habitual", base)).toContain("se pacta hasta el 30 de junio de 2028");
    expect(render("flat_habitual", base)).toContain("duración mínima de cinco años");
    const company = contractTermsSchema.parse({ ...base, landlord_name: "Pisos Lugo, S.L.", landlord_is_company: true, company_tax_id: "B12345674", company_representative: "Ana Casera López" });
    const s = render("flat_habitual", company);
    expect(s).toContain("duración mínima de siete años");
    expect(s).toContain("Pisos Lugo, S.L., con NIF B12345674, representada por Ana Casera López, con DNI/NIE 12345678Z");
    expect(contractKindErrors("flat_habitual", company)).toEqual({});
    expect(contractKindErrors("flat_habitual", { ...company, company_tax_id: "B12345678" })).toHaveProperty("company_tax_id");
  });

  it("certificado energético: obligatorio para enviar y va como anexo", () => {
    const sin = { ...base, energy_consumption: "" as const, energy_emissions: "" as const };
    expect(contractKindErrors("flat_habitual", sin)).toHaveProperty("energy_consumption");
    expect(hasPendingGaps(render("flat_habitual", sin))).toBe(true);
    expect(render("flat_habitual", base)).toContain("ANEXO I. CERTIFICADO DE EFICIENCIA ENERGÉTICA");
    expect(render("flat_seasonal", seasonal)).toContain("ANEXO II. CERTIFICADO DE EFICIENCIA ENERGÉTICA");
  });

  it("zona tensionada: última renta e índice de referencia", () => {
    expect(contractKindErrors("flat_habitual", base, true)).toMatchObject({ previous_rent: expect.any(String), reference_index: expect.any(String) });
    const t = contractTermsSchema.parse({ ...base, previous_rent: "300", reference_index: "Entre 280 y 340 €" });
    expect(contractKindErrors("flat_habitual", t, true)).toEqual({});
    expect(render("flat_habitual", t)).toMatch(/Última renta[^\n]*300\s€ al mes/);
    expect(render("flat_habitual", contractTermsSchema.parse({ ...base, previous_rent: "0", reference_index: "x" }))).toContain("no ha estado alquilada como vivienda en los últimos cinco años");
  });

  it("habitación: menciona el depósito de la fianza", () => {
    expect(render("room_habitual", base)).toContain("Instituto Galego da Vivenda e Solo");
  });
});
