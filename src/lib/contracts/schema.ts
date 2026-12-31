import { z } from "zod";

/**
 * Condiciones de un contrato (columna contracts.terms). El mismo esquema se usa
 * en el formulario del casero y en el servidor. Los datos de identificación de
 * cada parte (DNI/NIE, domicilio y email) NO van aquí: van en la tabla privada
 * contract_parties (ver src/lib/contracts/parties.ts). RDL 29/2026, bloque 1.
 */

/** Tipos que se pueden preparar: vivienda habitual o temporal, piso o habitación. */
export const CONTRACT_KINDS = ["flat_habitual", "flat_seasonal", "room_habitual", "room_seasonal"] as const;
export type ContractKind = (typeof CONTRACT_KINDS)[number];
/** 'room' (habitación por el Código Civil) ya no se ofrece: solo existe en contratos antiguos. */
export type AnyContractKind = ContractKind | "room";

export const CONTRACT_KIND_LABELS: Record<AnyContractKind, string> = {
  flat_habitual: "Vivienda habitual · piso entero",
  flat_seasonal: "Vivienda temporal · piso entero",
  room_habitual: "Vivienda habitual · habitación",
  room_seasonal: "Vivienda temporal · habitación",
  room: "Habitación (plantilla anterior)",
};

export const isRoomKind = (kind: string) => kind === "room" || kind === "room_habitual" || kind === "room_seasonal";
export const isSeasonalKind = (kind: string) => kind === "flat_seasonal" || kind === "room_seasonal";

export type ContractRegime = "habitual" | "seasonal";
export const REGIME_LABELS: Record<ContractRegime, string> = { habitual: "Vivienda habitual", seasonal: "Vivienda temporal" };

export function kindFor(object: "room" | "flat", regime: ContractRegime): ContractKind {
  return `${object}_${regime}` as ContractKind;
}
export function regimeOf(kind: string): ContractRegime {
  return isSeasonalKind(kind) ? "seasonal" : "habitual";
}
/** Un borrador antiguo de tipo 'room' pasa a habitación habitual. */
export function currentKind(kind: string, listingKind: "room" | "flat"): ContractKind {
  if ((CONTRACT_KINDS as readonly string[]).includes(kind)) return kind as ContractKind;
  return kindFor(listingKind, "habitual");
}

/** Cambia la versión cada vez que cambie el texto de las plantillas. */
export const TEMPLATE_VERSION = "2026-12-borrador-8";
/** Fecha de la última revisión de cada plantilla (se muestra en el editor y en el texto). */
export const TEMPLATE_REVIEWED_ON: Record<ContractKind, string> = {
  flat_habitual: "2026-12-31",
  flat_seasonal: "2026-12-31",
  room_habitual: "2026-12-31",
  room_seasonal: "2026-12-31",
};

/** Causas del contrato temporal. Sin causa no hay contrato temporal. */
export const SEASONAL_CAUSES = ["studies", "work", "medical", "works", "other"] as const;
export type SeasonalCause = (typeof SEASONAL_CAUSES)[number];
export const SEASONAL_CAUSE_LABELS: Record<SeasonalCause, string> = {
  studies: "Estudios",
  work: "Trabajo",
  medical: "Tratamiento médico",
  works: "Obras",
  other: "Otra",
};

/** Garantía adicional máxima, en mensualidades: 1 en temporal y 2 en habitual. */
export const GUARANTEE_MAX_MONTHS: Record<ContractRegime, number> = { seasonal: 1, habitual: 2 };
/** Duración del temporal: más de 31 días y hasta 12 meses. */
export const SEASONAL_MIN_DAYS = 31;
export const SEASONAL_MAX_MONTHS = 12;

/** Casilla obligatoria para enviar un temporal (la BD también la exige). Hommie no recibe el justificante. */
export const CAUSE_PROOF_LABEL = "He recibido y comprobado el justificante de la causa";
export const CAUSE_PROOF_MESSAGE = "Marca «He recibido y comprobado el justificante de la causa» antes de enviarlo.";
/** Lo que se explica al inquilino de un temporal: qué justificante dar al casero (fuera de Hommie). */
export const CAUSE_PROOF_TENANT_TEXT =
  "Este contrato es temporal: dale al casero, en mano o por email, un justificante de la causa. Basta con un justificante de citas o de asistencia (matrícula, carta de la empresa, cita médica…), sin diagnóstico ni datos de salud. No lo subas a Hommie: aquí no se guarda ningún documento.";

export const NO_CAUSE_MESSAGE =
  "Sin una causa concreta no se puede hacer un contrato temporal. Hazlo como vivienda habitual.";
/**
 * Avisos del filtro de cláusulas libres, con el motivo. El filtro solo detecta
 * algunas cláusulas: que no salte NO significa que el contrato sea legal, y
 * ningún texto puede darlo a entender (FREE_CLAUSE_HINT).
 */
export const FORBIDDEN_CLAUSE_MESSAGES = {
  insurance:
    "Quita esa parte: no se puede exigir al inquilino un seguro de impago (no permitido por el RDL 29/2026).",
  fees:
    "Quita esa parte: los gastos de gestión inmobiliaria y de formalización del contrato son del arrendador (no permitido por el art. 20 LAU).",
} as const;
/** Pista junto a las cláusulas libres: el filtro no da el contrato por bueno. */
export const FREE_CLAUSE_HINT =
  "Hommie avisa de algunas cláusulas no permitidas, pero no revisa el contrato: que no salga ningún aviso no significa que sea legal.";

/** Certificado de eficiencia energética (RD 390/2021): letra, o exenta. */
export const ENERGY_RATINGS = ["A", "B", "C", "D", "E", "F", "G", "exempt"] as const;
export const ENERGY_RATING_LABELS: Record<(typeof ENERGY_RATINGS)[number], string> = {
  A: "A",
  B: "B",
  C: "C",
  D: "D",
  E: "E",
  F: "F",
  G: "G",
  exempt: "La vivienda está exenta",
};

/** NIF de una sociedad (letra, 7 cifras y control), con el control comprobado. */
export function isValidCompanyTaxId(value: string): boolean {
  const m = /^([ABCDEFGHJNPQRSUVW])(\d{7})([0-9A-J])$/.exec(value.replace(/[\s-]/g, "").toUpperCase());
  if (!m) return false;
  const sum = [...m[2]!].reduce((acc, ch, i) => {
    const n = Number(ch) * (i % 2 === 0 ? 2 : 1);
    return acc + (n > 9 ? n - 9 : n);
  }, 0);
  const control = (10 - (sum % 10)) % 10;
  return m[3] === String(control) || m[3] === "JABCDEFGHI"[control];
}

const optionalChoice = <T extends readonly [string, ...string[]]>(values: T) =>
  z.preprocess((v) => (v === undefined || v === null ? "" : v), z.enum(values).or(z.literal("")));

const name = z.string().trim().min(5, { error: "Escribe el nombre y los apellidos" }).max(120);
const isoDate = z.iso.date({ error: "Fecha no válida" });
/** Máximo de la renta y de la garantía en el contrato (también lo dice el mensaje: auditoría, menor 19). */
export const CONTRACT_MONEY_MAX = 20000;
const money = (label: string, min: number) =>
  z.coerce
    .number({ error: `${label}: escribe un número` })
    .int({ error: `${label}: sin decimales` })
    .min(min, { error: `${label}: mínimo ${min} €` })
    .max(CONTRACT_MONEY_MAX, { error: `${label}: máximo ${CONTRACT_MONEY_MAX.toLocaleString("es-ES")} €` });

const normalize = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
/** Aviso con el motivo si el texto exige un seguro de impago o repercute gastos de gestión o formalización; si no, null. */
export function forbiddenClauseMessage(text: string): string | null {
  const t = normalize(text);
  if (/seguro (de )?(impago|alquiler|rentas|arrendamiento)/.test(t)) return FORBIDDEN_CLAUSE_MESSAGES.insurance;
  if (/(gastos|honorarios|costes?) de (gestion|formalizacion)/.test(t)) return FORBIDDEN_CLAUSE_MESSAGES.fees;
  return null;
}
export const hasForbiddenClause = (text: string) => forbiddenClauseMessage(text) !== null;
const freeText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .default("")
    .superRefine((s, ctx) => {
      const message = forbiddenClauseMessage(s);
      if (message) ctx.addIssue({ code: "custom", message });
    });

export const contractTermsSchema = z
  .object({
    landlord_name: name,
    tenant_name: name,
    address: z.string().trim().min(10, { error: "Escribe la dirección completa (calle, número, piso, código postal y ciudad)" }).max(300),
    room_description: z.string().trim().max(300).default(""),
    monthly_rent: money("Renta", 1),
    /** Fianza: siempre una mensualidad. No se edita: se calcula con la renta. */
    deposit: z.unknown().optional(),
    /** Garantía adicional (no es fianza). Opcional. */
    additional_guarantee: z.preprocess((v) => (v === "" || v === undefined || v === null ? 0 : v), money("Garantía adicional", 0)),
    payment_day: z.coerce.number().int().min(1, { error: "Día de pago entre 1 y 28" }).max(28, { error: "Día de pago entre 1 y 28" }),
    start_date: isoDate,
    end_date: z.preprocess((v) => (v === "" ? null : v), isoDate.nullable()).default(null),
    bills_included: z.boolean().default(false),
    bills_note: freeText(500),
    furnished: z.boolean().default(true),
    seasonal_cause: z.preprocess((v) => (v === undefined || v === null ? "" : v), z.enum(SEASONAL_CAUSES).or(z.literal(""))),
    seasonal_reason: z.string().trim().max(300).default(""),
    /** Arrendador persona jurídica: la prórroga obligatoria llega a siete años (art. 9.1 LAU). */
    landlord_is_company: z.boolean().default(false),
    company_tax_id: z.string().trim().max(20).default(""),
    company_representative: z.string().trim().max(120).default(""),
    energy_consumption: optionalChoice(ENERGY_RATINGS),
    energy_emissions: optionalChoice(ENERGY_RATINGS),
    /** Zona tensionada: última renta de la vivienda (0 = no se alquiló en los últimos cinco años). */
    previous_rent: z.preprocess(
      (v) => (v === "" || v === undefined || v === null ? null : v),
      money("Última renta", 0).nullable(),
    ),
    reference_index: z.string().trim().max(200).default(""),
    house_rules: freeText(2000),
    extra_clauses: freeText(3000),
  })
  .superRefine((t, ctx) => {
    if (t.end_date && t.end_date <= t.start_date) {
      ctx.addIssue({ code: "custom", path: ["end_date"], message: "La fecha de fin debe ser posterior a la de entrada" });
    }
    if (t.landlord_name.toLowerCase() === t.tenant_name.toLowerCase()) {
      ctx.addIssue({ code: "custom", path: ["tenant_name"], message: "Las dos partes no pueden tener el mismo nombre" });
    }
  })
  .transform((t) => ({ ...t, deposit: t.monthly_rent }));

export type ContractTerms = z.infer<typeof contractTermsSchema>;

/** Suma meses como Postgres (`fecha + interval 'n months'`): el 31 de enero + 1 mes = 28/29 de febrero. */
export function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const total = m - 1 + months;
  const year = y + Math.floor(total / 12);
  const month = ((total % 12) + 12) % 12;
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

/** Garantía adicional máxima en euros para este tipo de contrato. */
export function guaranteeMax(kind: string, monthlyRent: number): number {
  return monthlyRent * GUARANTEE_MAX_MONTHS[regimeOf(kind)];
}

/**
 * Lo que exige cada tipo además del esquema común. Con algún error, no se puede
 * enviar. `tensioned`: la vivienda está en una zona tensionada conocida.
 */
export function contractKindErrors(kind: string, t: ContractTerms, tensioned = false): Record<string, string> {
  const e: Record<string, string> = {};
  if (t.landlord_is_company) {
    if (!isValidCompanyTaxId(t.company_tax_id)) e.company_tax_id = "Escribe el NIF de la sociedad (letra, 7 cifras y control)";
    if (t.company_representative.length < 5) e.company_representative = "Escribe quién firma por la sociedad";
  }
  if (!t.energy_consumption) e.energy_consumption = "Elige la calificación de consumo del certificado energético";
  if (!t.energy_emissions) e.energy_emissions = "Elige la calificación de emisiones del certificado energético";
  if (tensioned) {
    if (t.previous_rent === null) e.previous_rent = "Escribe la última renta (0 si no se ha alquilado en los últimos cinco años)";
    if (!t.reference_index) e.reference_index = "Escribe el índice de referencia de precios de la vivienda";
  }
  const max = guaranteeMax(kind, t.monthly_rent);
  if (t.additional_guarantee > max) {
    e.additional_guarantee = isSeasonalKind(kind)
      ? "En vivienda temporal la garantía adicional no puede pasar de una mensualidad de renta."
      : "En vivienda habitual la garantía adicional no puede pasar de dos mensualidades de renta.";
  }
  if (isSeasonalKind(kind)) {
    if (!t.seasonal_cause) e.seasonal_cause = NO_CAUSE_MESSAGE;
    // Solo «Otra» se explica (en pocas palabras: sale en el Anexo I). Nunca datos de salud.
    else if (t.seasonal_cause === "other" && t.seasonal_reason.length < 10) {
      e.seasonal_reason = "Di en pocas palabras cuál es la causa (por ejemplo: traslado temporal por oposiciones)";
    }
    if (!t.end_date) e.end_date = "Un contrato temporal necesita fecha de fin";
    else if (t.end_date > t.start_date) {
      if (daysBetween(t.start_date, t.end_date) <= SEASONAL_MIN_DAYS) {
        e.end_date = "Un contrato temporal tiene que durar más de 31 días";
      } else if (t.end_date > addMonths(t.start_date, SEASONAL_MAX_MONTHS)) {
        e.end_date = "Un contrato temporal dura como mucho 12 meses";
      }
    }
  }
  return e;
}

/**
 * Tipo sugerido según el anuncio: el que eligió quien publica (vivienda habitual
 * o temporal). En anuncios sin tipo (anteriores al bloque 3): habitual si es
 * indefinido; si no, temporal.
 */
export function suggestedKind(listingKind: "room" | "flat", rentalTerm: string, rentalType?: string | null): ContractKind {
  if (rentalType === "habitual" || rentalType === "seasonal") return kindFor(listingKind, rentalType);
  return kindFor(listingKind, rentalTerm === "indefinite" ? "habitual" : "seasonal");
}
