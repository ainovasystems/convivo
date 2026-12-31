import { ENERGY_RATINGS } from "@/lib/contracts/schema";
import { isTensionedZone } from "@/lib/listings/tensioned-zones";

/**
 * Datos obligatorios de un anuncio de habitación o piso (auditoría legal).
 * Energía: RD 390/2021, art. 17.3. Índice, límite, registro y gran tenedor:
 * RDL 29/2026, art. 20. BORRADOR pendiente de revisión del abogado.
 */
export type EnergyRating = (typeof ENERGY_RATINGS)[number];

export const LARGE_HOLDER_LABEL = "Soy gran tenedor de vivienda (más de 10 viviendas o 1.500 m², o 5 en algunas zonas)";

export type LegalInfo = {
  city: string | null;
  energyConsumption: EnergyRating | null;
  energyEmissions: EnergyRating | null;
  referenceIndex: string | null;
  rentLimit: number | null;
};

export function legalInfoErrors(d: LegalInfo): Record<string, string> {
  const e: Record<string, string> = {};
  if (!d.energyConsumption) e.energyConsumption = "Elige la calificación de consumo del certificado energético (o marca que está exenta)";
  if (!d.energyEmissions) e.energyEmissions = "Elige la calificación de emisiones del certificado energético (o marca que está exenta)";
  if (isTensionedZone(d.city)) {
    if (!d.referenceIndex) e.referenceIndex = "En zona tensionada hay que poner el índice de referencia del precio";
    if (d.rentLimit === null) e.rentLimit = "En zona tensionada hay que poner el límite de renta que se aplica";
  }
  return e;
}

/** «Consumo E · Emisiones D» o «Exenta». Nulo en anuncios que todavía no lo indican. */
export function energyText(consumption: string | null, emissions: string | null): string | null {
  if (consumption === "exempt" || emissions === "exempt") return "Exenta";
  if (!consumption && !emissions) return null;
  return [consumption ? `Consumo ${consumption}` : null, emissions ? `Emisiones ${emissions}` : null].filter(Boolean).join(" · ");
}
