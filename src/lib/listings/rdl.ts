import { addMonths, SEASONAL_CAUSES, type SeasonalCause } from "@/lib/contracts/schema";
import type { RentalTerm } from "@/lib/listings/options";

/**
 * Normas de publicación de anuncios del RDL 29/2026 (bloque 2 de 2). ÚNICO
 * sitio con los textos y las reglas; la base de datos las repite en
 * `20261201000200_rdl_29_2026_listings.sql` (si cambias una, cambia la otra).
 *
 * BORRADOR pendiente de revisión del abogado: los textos explican la norma en
 * lenguaje llano, no son un asesoramiento legal.
 */

/** Hommie es solo para alquileres de más de 31 días: el periodo dura al menos 32. */
export const MIN_LISTING_DAYS = 32;
/** Una estancia mínima de 1 mes puede ser de 28 a 31 días: la mínima es de 2 meses. */
export const MIN_STAY_MONTHS_FLOOR = 2;
/** Un alquiler temporal dura como mucho 12 meses (como en el contrato). */
export const TEMPORAL_MAX_MONTHS = 12;

export const SHORT_STAY_MESSAGE =
  "Hommie es solo para alquileres de más de 31 días: el periodo tiene que durar al menos 32 días.";
export const MIN_STAY_MESSAGE =
  "La estancia mínima tiene que ser de 2 meses o más: Hommie es solo para alquileres de más de 31 días.";
export const TEMPORAL_TOO_LONG_MESSAGE =
  "Un alquiler temporal dura como mucho 12 meses. Si es para más tiempo, elige «Sin fecha de fin» (vivienda habitual).";
export const NO_CAUSE_MESSAGE =
  "Elige la causa del alquiler temporal. Si no hay una causa concreta, elige «Sin fecha de fin» (vivienda habitual).";

/** Un anuncio es temporal si tiene fecha de fin (curso o fechas concretas). */
export const isTemporal = (term: RentalTerm | "" | null | undefined) => !!term && term !== "indefinite";

/** Particular o profesional: lo declara quien publica (no se verifica). */
export const PUBLISHER_TYPES = ["individual", "professional"] as const;
export type PublisherType = (typeof PUBLISHER_TYPES)[number];
export const PUBLISHER_TYPE_LABELS: Record<PublisherType, string> = {
  individual: "Particular",
  professional: "Profesional",
};
export const PUBLISHER_TYPE_HINT =
  "Profesional: alquilas o gestionas viviendas como actividad (inmobiliaria, gestora…). Se verá en el anuncio.";
export const PUBLISHER_TYPE_MESSAGE = "Indica si publicas como particular o como profesional.";

/** Quién ofrece la vivienda: el propietario (o quien la gestiona en su nombre) o un inquilino que realquila. */
export const PUBLISHER_ROLES = ["owner", "tenant"] as const;
export type PublisherRole = (typeof PUBLISHER_ROLES)[number];
export const PUBLISHER_ROLE_LABELS: Record<PublisherRole, string> = {
  owner: "Soy el propietario (o la gestiono en su nombre)",
  tenant: "Soy inquilino y la realquilo",
};
export const PUBLISHER_ROLE_MESSAGE = "Indica si eres el propietario o si realquilas.";

export const SUBLET_CONSENT_LABEL = "Tengo el consentimiento escrito del propietario para realquilar";
export const SUBLET_CONSENT_MESSAGE =
  "Para realquilar hace falta el consentimiento escrito del propietario. Marca la casilla si lo tienes; si no, no se puede publicar.";

/** Causas del alquiler temporal: las mismas que en el contrato. */
export const LISTING_SEASONAL_CAUSES = SEASONAL_CAUSES;
export const SEASONAL_CAUSE_OPTION_LABELS: Record<SeasonalCause, string> = {
  studies: "Estudios",
  work: "Trabajo",
  medical: "Tratamiento médico",
  works: "Obras",
  other: "Otra",
};
/** Lo único que se ve en la ficha: el tipo de causa, nunca el detalle ni documentos. */
export const SEASONAL_CAUSE_TAGS: Record<SeasonalCause, string> = {
  studies: "Alquiler temporal por estudios",
  work: "Alquiler temporal por trabajo",
  medical: "Alquiler temporal por tratamiento médico",
  works: "Alquiler temporal por obras",
  other: "Alquiler temporal (otra causa)",
};

const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

/**
 * Errores de duración, en su campo, para marcarlos mientras se escribe:
 * menos de 32 días, más de 12 meses en un temporal (salvo «busco») y estancia
 * mínima de 1 mes. Solo se mira el fin si es posterior a la entrada (si no, ya
 * lo dice el aviso de fechas).
 */
export function durationErrors(
  isSeeking: boolean,
  d: { rentalTerm: RentalTerm; start: string | null; availableUntil: string | null; minStayMonths: number | null },
): Record<string, string> {
  const e: Record<string, string> = {};
  if (isTemporal(d.rentalTerm) && d.start && d.availableUntil && d.availableUntil > d.start) {
    if (daysBetween(d.start, d.availableUntil) < MIN_LISTING_DAYS) e.availableUntil = SHORT_STAY_MESSAGE;
    else if (!isSeeking && d.availableUntil > addMonths(d.start, TEMPORAL_MAX_MONTHS)) e.availableUntil = TEMPORAL_TOO_LONG_MESSAGE;
  }
  if (!isSeeking && d.minStayMonths !== null && d.minStayMonths < MIN_STAY_MONTHS_FLOOR) e.minStayMonths = MIN_STAY_MESSAGE;
  return e;
}

/** Lo que falta declarar para publicar una habitación o un piso. */
export function declarationErrors(d: {
  rentalTerm: RentalTerm;
  publisherType: PublisherType | null;
  publisherRole: PublisherRole | null;
  subletConsent: boolean;
  seasonalCause: SeasonalCause | null;
}): Record<string, string> {
  const e: Record<string, string> = {};
  if (!d.publisherType) e.publisherType = PUBLISHER_TYPE_MESSAGE;
  if (!d.publisherRole) e.publisherRole = PUBLISHER_ROLE_MESSAGE;
  else if (d.publisherRole === "tenant" && !d.subletConsent) e.subletConsent = SUBLET_CONSENT_MESSAGE;
  if (isTemporal(d.rentalTerm) && !d.seasonalCause) e.seasonalCause = NO_CAUSE_MESSAGE;
  return e;
}

/** Fila del anuncio tal como la guarda la BD (lo necesario para las normas). */
export type ListingRuleRow = {
  kind: "room" | "flat" | "seeking";
  rental_term: RentalTerm;
  available_from: string | null;
  move_in_date: string | null;
  available_until: string | null;
  min_stay_months: number | null;
  publisher_type: string | null;
  publisher_role: string | null;
  sublet_consent_at: string | null;
  seasonal_cause: string | null;
};

const asType = (v: string | null) => ((PUBLISHER_TYPES as readonly string[]).includes(v ?? "") ? (v as PublisherType) : null);
const asRole = (v: string | null) => ((PUBLISHER_ROLES as readonly string[]).includes(v ?? "") ? (v as PublisherRole) : null);
const asCause = (v: string | null) => ((SEASONAL_CAUSES as readonly string[]).includes(v ?? "") ? (v as SeasonalCause) : null);

/**
 * Qué impide volver a publicar un anuncio ya guardado (por ejemplo, uno que se
 * pausó al entrar en vigor estas normas): «Mis anuncios» lo explica y
 * «Reactivar» no lo intenta. Vacío si cumple.
 */
export function listingRuleIssues(l: ListingRuleRow): string[] {
  const isSeeking = l.kind === "seeking";
  const errors = {
    ...durationErrors(isSeeking, {
      rentalTerm: l.rental_term,
      start: isSeeking ? l.move_in_date : l.available_from,
      availableUntil: l.available_until,
      minStayMonths: l.min_stay_months,
    }),
    ...(isSeeking
      ? {}
      : declarationErrors({
          rentalTerm: l.rental_term,
          publisherType: asType(l.publisher_type),
          publisherRole: asRole(l.publisher_role),
          subletConsent: l.sublet_consent_at !== null,
          seasonalCause: asCause(l.seasonal_cause),
        })),
  };
  return [...new Set(Object.values(errors))];
}

/** Etiquetas de la ficha: «Particular»/«Profesional» y, si es temporal, su causa. */
export function listingTags(l: Pick<ListingRuleRow, "kind" | "rental_term" | "publisher_type" | "seasonal_cause">): string[] {
  if (l.kind === "seeking") return [];
  const tags: string[] = [];
  const type = asType(l.publisher_type);
  if (type) tags.push(PUBLISHER_TYPE_LABELS[type]);
  const cause = asCause(l.seasonal_cause);
  if (isTemporal(l.rental_term) && cause) tags.push(SEASONAL_CAUSE_TAGS[cause]);
  return tags;
}
