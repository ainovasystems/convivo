import { cityPagePath, SEO_CITIES } from "@/lib/seo/cities";

export type CityCounts = Record<string, Partial<Record<"room" | "flat" | "seeking", number>>>;

/**
 * Ciudades de la portada que tienen anuncios activos, con su enlace: la página
 * de habitaciones o de pisos si la ciudad tiene una (SEO) y hay anuncios de ese
 * tipo; si no, la búsqueda de esa ciudad. Sin anuncios, la ciudad no sale.
 */
export function homeCityLinks(candidates: readonly string[], counts: CityCounts): { name: string; href: string }[] {
  return candidates.flatMap((name) => {
    const c = counts[name] ?? {};
    const room = c.room ?? 0;
    const flat = c.flat ?? 0;
    if (room + flat + (c.seeking ?? 0) === 0) return [];
    const seo = SEO_CITIES.find((s) => s.name === name);
    const href =
      seo && room > 0
        ? cityPagePath("habitaciones", seo.slug)
        : seo && flat > 0
          ? cityPagePath("pisos", seo.slug)
          : `/anuncios?ciudad=${encodeURIComponent(name)}`;
    return [{ name, href }];
  });
}
