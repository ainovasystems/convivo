import { findCity } from "@/lib/listings/cities";
import { regionRules } from "@/lib/regions";

/**
 * Zonas declaradas tensionadas en las que Hommie avisa (solo informativo: no
 * calcula ni limita el precio). ÚNICO sitio con la lista: para añadir una,
 * su nombre oficial de `cities.ts`. Lugo no lo está. BORRADOR pendiente de
 * revisión del abogado.
 */
export const TENSIONED_CITIES = ["A Coruña", "Santiago de Compostela"] as const;

/** ¿La ciudad del anuncio (escrita como sea: «Santiago», «La Coruña»…) está en zona tensionada? */
export function isTensionedZone(city: string | null | undefined): boolean {
  const known = findCity(city);
  return !!known && (TENSIONED_CITIES as readonly string[]).includes(known.name);
}

/** Comunidades con municipios tensionados cuya lista no tenemos: se avisa sin decir cuáles. */
export function hasTensionedAreas(province: string | null | undefined): boolean {
  return regionRules(province)?.zonas_tensionadas === true;
}

export const TENSIONED_ZONE_NOTICES = {
  community:
    "En tu comunidad hay municipios declarados zona tensionada, donde puede haber un límite al precio del alquiler. Comprueba si el tuyo es uno.",
  listing: "Esta zona está declarada tensionada y puede haber un límite al precio del alquiler. Compruébalo antes de publicar.",
  contract: "Esta zona está declarada tensionada y puede haber un límite al precio del alquiler. Compruébalo antes de enviar el contrato.",
} as const;
