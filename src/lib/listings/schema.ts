import { ENERGY_RATINGS } from "@/lib/contracts/schema";
import { legalInfoErrors } from "@/lib/listings/legal-info";
import { z } from "zod";

import { madridToday } from "@/lib/contracts/deposit-tracking";
import { SEASONAL_CAUSES } from "@/lib/contracts/schema";
import { contractAvailability } from "@/lib/contracts/availability";
import { findCity } from "@/lib/listings/cities";
import { listingTextSchema } from "@/lib/listings/discrimination";
import { listingPersonalDataSchema } from "@/lib/moderation/personal-data";
import { LISTING_KINDS, MAX_PHOTOS, PROVINCES, RENTAL_TERMS, RULE_KEYS } from "@/lib/listings/options";
import { declarationErrors, durationErrors, PUBLISHER_ROLES, PUBLISHER_TYPES, RENTAL_TYPES } from "@/lib/listings/rdl";

/**
 * Esquemas de anuncio. Reflejan los CHECK de la tabla public.listings:
 *  - listingDraftSchema: todo opcional (autoguardado del borrador).
 *  - listingPublishSchema: lo obligatorio para publicar, según el tipo.
 */

const text = (max: number) => z.string().trim().max(max, { error: `Máximo ${max} caracteres` });
const nullableText = (max: number) =>
  text(max)
    .transform((v) => (v === "" ? null : v))
    .nullable();
const int = (min: number, max: number, label: string) =>
  z.coerce
    .number({ error: `${label}: escribe un número` })
    .int({ error: `${label}: sin decimales` })
    .min(min, { error: `${label}: mínimo ${min}` })
    .max(max, { error: `${label}: máximo ${max}` });
const optionalInt = (min: number, max: number, label: string) =>
  z.preprocess((v) => (v === "" || v === undefined ? null : v), int(min, max, label).nullable());
const isoDate = z.iso.date({ error: "Fecha no válida" });
const optionalDate = z.preprocess((v) => (v === "" || v === undefined ? null : v), isoDate.nullable());
const optionalBool = z.boolean().nullable();

export const rulesSchema = z.partialRecord(z.enum(RULE_KEYS), z.boolean());

export const addressSchema = z.object({
  addressLine: text(200),
  floorDoor: text(40),
  postalCode: z
    .string()
    .trim()
    .regex(/^(\d{5})?$/, { error: "El código postal tiene 5 cifras" }),
});

export const listingDraftSchema = z.object({
  title: text(120).default(""),
  description: text(5000).default(""),
  city: nullableText(80).default(null),
  province: z.enum(PROVINCES, { error: "Elige una provincia" }).nullable().default(null),
  neighborhood: nullableText(120).default(null),
  monthlyRent: optionalInt(50, 20000, "Precio").default(null),
  deposit: optionalInt(0, 100000, "Fianza").default(null),
  availableFrom: optionalDate.default(null),
  minStayDays: optionalInt(1, 1830, "Estancia mínima").default(null),
  billsIncluded: optionalBool.default(null),
  furnished: optionalBool.default(null),
  rules: rulesSchema.default({}),
  sizeM2: optionalInt(5, 2000, "Superficie").default(null),
  bedrooms: optionalInt(0, 50, "Habitaciones").default(null),
  bathrooms: optionalInt(0, 20, "Baños").default(null),
  currentFlatmates: optionalInt(0, 20, "Compañeros").default(null),
  maxBudget: optionalInt(50, 20000, "Presupuesto").default(null),
  zones: z.array(text(60).min(1)).max(10, { error: "Máximo 10 zonas" }).default([]),
  moveInDate: optionalDate.default(null),
  rentalTerm: z.enum(RENTAL_TERMS).catch("indefinite").default("indefinite"),
  availableUntil: optionalDate.default(null),
  address: addressSchema.default({ addressLine: "", floorDoor: "", postalCode: "" }),
  // RDL 29/2026 (bloques 2 y 3): tipo de alquiler, declaración de quien publica y causa del temporal.
  rentalType: z.enum(RENTAL_TYPES).nullable().catch(null).default(null),
  publisherType: z.enum(PUBLISHER_TYPES).nullable().catch(null).default(null),
  publisherRole: z.enum(PUBLISHER_ROLES).nullable().catch(null).default(null),
  subletConsent: z.boolean().catch(false).default(false),
  signsInHommie: z.boolean().catch(false).default(false),
  seasonalCause: z.enum(SEASONAL_CAUSES).nullable().catch(null).default(null),
  // Datos obligatorios del anuncio (src/lib/listings/legal-info.ts).
  energyConsumption: z.enum(ENERGY_RATINGS).nullable().catch(null).default(null),
  energyEmissions: z.enum(ENERGY_RATINGS).nullable().catch(null).default(null),
  referenceIndex: nullableText(200).default(null),
  rentLimit: optionalInt(1, 20000, "Límite de renta").default(null),
  largeHolder: z.boolean().catch(false).default(false),
  registryCode: nullableText(60).default(null),
});

export type ListingDraft = z.infer<typeof listingDraftSchema>;
export type ListingDraftInput = z.input<typeof listingDraftSchema>;

/**
 * Borrador con algún campo no válido (un precio de -50, un código postal a
 * medias…): se aparta SOLO lo que está mal y se guarda todo lo demás, para que
 * un número fuera de rango no impida guardar el resto (auditoría I8).
 * Devuelve el borrador ya limpio y, por campo, el motivo de lo apartado; `null`
 * si ni así se puede leer.
 */
export function salvageDraft(input: unknown): { data: ListingDraft; dropped: Record<string, string> } | null {
  const first = listingDraftSchema.safeParse(input);
  if (first.success) return { data: first.data, dropped: {} };
  if (typeof input !== "object" || input === null) return null;
  const copy: Record<string, unknown> = { ...(input as Record<string, unknown>) };
  const dropped: Record<string, string> = {};
  for (const issue of first.error.issues) {
    const [key, sub] = issue.path;
    if (typeof key !== "string") return null;
    dropped[issue.path.join(".")] ??= issue.message;
    if (key === "address" && typeof sub === "string" && typeof copy.address === "object" && copy.address !== null) {
      copy.address = { ...(copy.address as Record<string, unknown>), [sub]: "" };
    } else {
      delete copy[key]; // vuelve a su valor por defecto (vacío)
    }
  }
  const second = listingDraftSchema.safeParse(copy);
  return second.success ? { data: second.data, dropped } : null;
}

const required = <T>(v: T | null | undefined) => v !== null && v !== undefined;

/** Datos personales en el texto público del anuncio, por campo. Se aplica también al guardar un borrador. */
export function listingTextErrors(d: Pick<ListingDraft, "title" | "description" | "zones" | "neighborhood">): Record<string, string> {
  const e: Record<string, string> = {};
  const r = listingPersonalDataSchema.safeParse(d);
  if (!r.success) for (const issue of r.error.issues) e[String(issue.path[0])] ??= issue.message;
  return e;
}

/** Junta los avisos de un mismo campo en vez de enseñar solo el primero (auditoría, menor 9). */
function addError(e: Record<string, string>, field: string, message: string) {
  if (!e[field]) e[field] = message;
  else if (!e[field].includes(message)) e[field] = `${e[field]} ${message}`;
}

/**
 * Avisos del texto público que se marcan mientras se escribe: requisitos
 * discriminatorios (src/lib/listings/discrimination.ts) y datos personales
 * (src/lib/moderation/personal-data.ts). Si un campo tiene los dos, se ven
 * los dos a la vez, no uno detrás de otro (auditoría, menor 9).
 */
export function liveTextErrors(d: Pick<ListingDraft, "title" | "description" | "zones" | "neighborhood">): Record<string, string> {
  const e: Record<string, string> = {};
  const text = listingTextSchema.safeParse({ title: d.title, description: d.description, zones: d.zones });
  if (!text.success) {
    for (const issue of text.error.issues) addError(e, String(issue.path[0]), issue.message);
  }
  for (const [field, message] of Object.entries(listingTextErrors(d))) addError(e, field, message);
  return e;
}

/** Nombre visible del campo de entrada, para decir qué fecha está mal. */
const startLabel = (kind: (typeof LISTING_KINDS)[number]) => (kind === "seeking" ? "Fecha de entrada" : "Disponible desde");

/**
 * Errores de fechas que se pueden marcar mientras se escribe, en su propio campo
 * (auditoría, menores 11 y 12):
 *  - en un anuncio nuevo (borrador), «Disponible desde» no puede ser anterior a hoy;
 *  - el fin del periodo tiene que ser posterior a la fecha de entrada, y el aviso dice cuál de las dos.
 * Un anuncio ya publicado conserva su fecha aunque haya pasado.
 */
export function dateErrors(
  kind: (typeof LISTING_KINDS)[number],
  d: Pick<ListingDraft, "availableFrom" | "moveInDate" | "rentalTerm" | "availableUntil" | "minStayDays" | "rentalType">,
  opts: { newListing?: boolean; today?: string } = {},
): Record<string, string> {
  const e: Record<string, string> = {};
  const today = opts.today ?? madridToday();
  if (opts.newListing && kind !== "seeking" && d.availableFrom && d.availableFrom < today) {
    e.availableFrom = "«Disponible desde» no puede ser una fecha pasada: pon hoy o una fecha futura.";
  }
  const start = kind === "seeking" ? d.moveInDate : d.availableFrom;
  if (d.rentalTerm !== "indefinite" && d.availableUntil && start && d.availableUntil <= start) {
    e.availableUntil = `«Hasta (último día)» tiene que ser posterior a «${startLabel(kind)}».`;
  }
  // RDL 29/2026: más de 31 días, y un temporal con fecha de fin y como mucho 12 meses (src/lib/listings/rdl.ts).
  const duration = durationErrors(kind === "seeking", {
    rentalType: d.rentalType,
    rentalTerm: d.rentalTerm,
    start,
    availableUntil: d.availableUntil,
    minStayDays: d.minStayDays,
  });
  for (const [field, message] of Object.entries(duration)) e[field] ??= message;
  return e;
}

/**
 * Comprueba lo necesario para publicar. Devuelve errores por campo (vacío si
 * se puede publicar). Separado del esquema de borrador para poder enseñar en
 * el paso "Revisión" qué falta exactamente. `newListing`: es un borrador (las
 * fechas pasadas no valen al publicarlo por primera vez).
 */
/** La fianza es de una mensualidad como máximo: lo demás es garantía adicional y va en el contrato. */
export const DEPOSIT_TOO_HIGH_MESSAGE =
  "La fianza es de una mensualidad como máximo. Si vas a pedir una garantía adicional, acuérdala en el contrato, donde va aparte.";

export function depositErrors(kind: (typeof LISTING_KINDS)[number], d: ListingDraft): Record<string, string> {
  const tooHigh = kind !== "seeking" && d.deposit !== null && d.monthlyRent !== null && d.deposit > d.monthlyRent;
  return tooHigh ? { deposit: DEPOSIT_TOO_HIGH_MESSAGE } : {};
}

export function publishErrors(
  kind: (typeof LISTING_KINDS)[number],
  d: ListingDraft,
  opts: { newListing?: boolean; today?: string } = {},
): Record<string, string> {
  const e: Record<string, string> = {};
  if (d.title.trim().length < 10) e.title = "El título debe tener al menos 10 caracteres";
  if (d.description.trim().length < 30) e.description = "La descripción debe tener al menos 30 caracteres";
  if (!d.city) e.city = "Indica la ciudad";
  if (!d.province && !findCity(d.city)) e.province = "Elige la provincia";

  if (kind === "seeking") {
    if (!required(d.maxBudget)) e.maxBudget = "Indica tu presupuesto máximo";
    if (d.zones.length === 0) e.zones = "Indica al menos una zona";
    if (!required(d.moveInDate)) e.moveInDate = "Indica cuándo quieres entrar";
  } else {
    if (!required(d.monthlyRent)) e.monthlyRent = "Indica el precio mensual";
    if (!required(d.availableFrom)) e.availableFrom = "Indica desde cuándo está disponible";
    // Habitual o temporal, particular o profesional, propietario o realquiler (con consentimiento) y causa del temporal.
    Object.assign(e, declarationErrors(d), legalInfoErrors(d), depositErrors(kind, d));
  }
  for (const [field, message] of Object.entries(liveTextErrors(d))) addError(e, field, message);

  if (d.rentalTerm !== "indefinite" && !d.availableUntil) e.availableUntil = "Indica hasta cuándo";
  for (const [field, message] of Object.entries(dateErrors(kind, d, opts))) e[field] ??= message;
  return e;
}

export const photosSchema = z.array(z.string().min(1)).max(MAX_PHOTOS, { error: `Máximo ${MAX_PHOTOS} fotos` });

/** Las fotos deben estar en la carpeta {owner}/{listing}/ del bucket. */
export function photoPathBelongsTo(path: string, ownerId: string, listingId: string) {
  return new RegExp(`^${ownerId}/${listingId}/[A-Za-z0-9._-]{1,100}$`).test(path);
}

/** Campos que no aplican al tipo se envían a null (respetan el CHECK de exclusividad). */
export function toListingRow(kind: (typeof LISTING_KINDS)[number], d: ListingDraft) {
  const isSeeking = kind === "seeking";
  // Si la ciudad es conocida, manda su provincia (y su nombre oficial).
  const known = findCity(d.city);
  const start = isSeeking ? d.moveInDate : d.availableFrom;
  const until = d.rentalTerm === "indefinite" ? null : d.availableUntil;
  return {
    title: d.title,
    description: d.description,
    city: known?.name ?? d.city,
    province: known?.province ?? d.province,
    rental_term: d.rentalTerm,
    // En borradores puede quedar incoherente mientras se escribe: no se guarda.
    available_until: until && start && until <= start ? null : until,
    neighborhood: d.neighborhood,
    monthly_rent: isSeeking ? null : d.monthlyRent,
    deposit: isSeeking ? null : d.deposit,
    available_from: isSeeking ? null : d.availableFrom,
    min_stay_days: isSeeking ? null : d.minStayDays,
    bills_included: isSeeking ? null : d.billsIncluded,
    furnished: isSeeking ? null : d.furnished,
    rules: isSeeking ? {} : d.rules,
    size_m2: isSeeking ? null : d.sizeM2,
    bedrooms: isSeeking ? null : d.bedrooms,
    bathrooms: isSeeking ? null : d.bathrooms,
    current_flatmates: kind === "room" ? d.currentFlatmates : null,
    max_budget: isSeeking ? d.maxBudget : null,
    zones: isSeeking ? d.zones : [],
    move_in_date: isSeeking ? d.moveInDate : null,
    publisher_type: isSeeking ? null : d.publisherType,
    publisher_role: isSeeking ? null : d.publisherRole,
    // La fecha la fija la BD la primera vez que se marca (y la conserva después).
    sublet_consent_at: !isSeeking && d.publisherRole === "tenant" && d.subletConsent ? new Date().toISOString() : null,
    rental_type: isSeeking ? null : d.rentalType,
    // Solo donde Hommie tiene contrato para ese tipo de vivienda.
    signs_in_hommie: kind !== "seeking" && d.signsInHommie && contractAvailability(kind, known?.province ?? d.province).available,
    energy_consumption: isSeeking ? null : d.energyConsumption,
    energy_emissions: isSeeking ? null : d.energyEmissions,
    reference_index: isSeeking ? null : d.referenceIndex,
    rent_limit: isSeeking ? null : d.rentLimit,
    large_holder: !isSeeking && d.largeHolder,
    registry_code: isSeeking ? null : d.registryCode,
    // La causa solo existe en un temporal.
    seasonal_cause: !isSeeking && d.rentalType === "seasonal" ? d.seasonalCause : null,
  };
}
