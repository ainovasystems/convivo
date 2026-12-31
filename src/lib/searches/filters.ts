import { filterChips, parseFilters, type ListingFilters } from "@/lib/listings/filters";

/** De los filtros de la URL a lo que se guarda: sin orden ni página. */
export function searchToSave(params: Record<string, string>): ListingFilters {
  const f = parseFilters(params);
  delete f.orden;
  delete f.pagina;
  return Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined)) as ListingFilters;
}

/** «Habitación · Lugo · Hasta 300 €», con los mismos textos que los chips. */
export function searchLabel(f: ListingFilters): string {
  return filterChips(f).map((c) => c.label).join(" · ") || "Cualquier anuncio";
}
