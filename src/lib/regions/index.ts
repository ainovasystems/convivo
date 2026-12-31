/**
 * Comunidades autónomas. La ley la marca dónde está la vivienda; la zona elegida
 * al entrar solo sirve para buscar. Los datos legales viven en `rules.json`
 * (investigación pendiente de abogado): solo se enseñan con confianza alta o media.
 */
import rules from "./rules.json";
import type { Province } from "@/lib/listings/options";

export const PROVINCES_BY_REGION = {
  "ES-AN": ["Almería", "Cádiz", "Córdoba", "Granada", "Huelva", "Jaén", "Málaga", "Sevilla"],
  "ES-AR": ["Huesca", "Teruel", "Zaragoza"],
  "ES-AS": ["Asturias"],
  "ES-IB": ["Illes Balears"],
  "ES-CN": ["Las Palmas", "Santa Cruz de Tenerife"],
  "ES-CB": ["Cantabria"],
  "ES-CL": ["Ávila", "Burgos", "León", "Palencia", "Salamanca", "Segovia", "Soria", "Valladolid", "Zamora"],
  "ES-CM": ["Albacete", "Ciudad Real", "Cuenca", "Guadalajara", "Toledo"],
  "ES-CT": ["Barcelona", "Girona", "Lleida", "Tarragona"],
  "ES-VC": ["Alicante", "Castellón", "Valencia"],
  "ES-EX": ["Badajoz", "Cáceres"],
  "ES-GA": ["A Coruña", "Lugo", "Ourense", "Pontevedra"],
  "ES-RI": ["La Rioja"],
  "ES-MD": ["Madrid"],
  "ES-MC": ["Murcia"],
  "ES-NC": ["Navarra"],
  "ES-PV": ["Álava", "Bizkaia", "Gipuzkoa"],
  "ES-CE": ["Ceuta"],
  "ES-ML": ["Melilla"],
} as const satisfies Record<string, readonly Province[]>;

export type RegionCode = keyof typeof PROVINCES_BY_REGION;
export const REGION_CODES = Object.keys(PROVINCES_BY_REGION) as [RegionCode, ...RegionCode[]];
/** Cookie con la zona que eligió la persona (preferencia pedida por ella: no necesita consentimiento). */
export const REGION_COOKIE = "hommie_zona";

export function isRegionCode(value: unknown): value is RegionCode {
  return typeof value === "string" && Object.hasOwn(PROVINCES_BY_REGION, value);
}

const data = new Map(rules.comunidades.map((c) => [c.codigo, c]));

export function regionName(code: RegionCode): string {
  return data.get(code)!.nombre;
}

export const REGIONS = REGION_CODES.map((code) => ({ code, name: regionName(code) })).sort((a, b) => a.name.localeCompare(b.name, "es"));

export function communityOf(province: string | null | undefined): RegionCode | null {
  return REGION_CODES.find((c) => (PROVINCES_BY_REGION[c] as readonly string[]).includes(province ?? "")) ?? null;
}

export function regionRules(province: string | null | undefined) {
  const code = communityOf(province);
  return code ? { code, ...data.get(code)! } : null;
}

const reliable = (confidence: string | null | undefined) => confidence === "alta" || confidence === "media";

/** Frases sobre el depósito de la fianza en la comunidad de la vivienda; genéricas si no está confirmado. */
export function depositSentences(province: string | null | undefined): string[] {
  const generic = [
    "La fianza se deposita en el organismo de vivienda de tu comunidad autónoma. En algunas comunidades no es obligatorio depositarla. Consúltalo allí.",
  ];
  const region = regionRules(province);
  if (!region || !reliable(region.fianza.confianza)) return generic;
  const f = region.fianza;
  if (f.deposito_obligatorio === false) return [`En ${region.nombre} no es obligatorio depositar la fianza en un organismo público.`];
  if (!f.organismo) return generic;
  return [
    `En ${region.nombre}, la fianza se deposita en: ${f.organismo}.`,
    ...(f.plazo && !/pendiente|según/.test(f.plazo) ? [`Plazo: ${f.plazo}.`] : []),
    ...(f.habitaciones === true ? ["También en el alquiler de una habitación."] : []),
  ];
}
