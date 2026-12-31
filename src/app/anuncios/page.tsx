import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";

import { saveSearch } from "@/app/mis-alertas/actions";
import { FiltersPanel } from "@/components/listings/filters-form";
import { ListingCard } from "@/components/listings/listing-card";
import { Pagination } from "@/components/listings/pagination";
import { invertedPriceRange, parseFilters, serializeFilters } from "@/lib/listings/filters";
import { KIND_LABELS } from "@/lib/listings/options";
import { searchListings } from "@/lib/listings/queries";
import { isRegionCode, REGION_COOKIE } from "@/lib/regions";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const f = parseFilters(await searchParams);
  const what = f.tipo ? KIND_LABELS[f.tipo] : "Habitaciones y pisos compartidos";
  const where = f.ciudad ?? f.provincia;
  return {
    title: where ? `${what} en ${where}` : what,
    description: `Anuncios de vivienda compartida${where ? ` en ${where}` : ""} con perfiles y reseñas.`,
    // Una sola URL canónica; las combinaciones de filtros no se indexan (ver el middleware).
    alternates: { canonical: "/anuncios" },
    // Solo si hay filtros: una clave `robots: undefined` taparía la del layout (noindex en pruebas).
    ...(Object.keys(await searchParams).length ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function ListingsPage({ searchParams }: Props) {
  const params = await searchParams;
  const asked = parseFilters(params);
  // Sin zona, provincia ni ciudad en la URL, se busca en la que eligió al entrar.
  const saved = (await cookies()).get(REGION_COOKIE)?.value;
  if (!asked.zona && !asked.provincia && !asked.ciudad && isRegionCode(saved)) asked.zona = saved;
  // Precio mínimo mayor que el máximo: no se aplica y se explica (auditoría, menor 5).
  const inverted = invertedPriceRange(params);
  const { items, total, page, requestedPage } = await searchListings(asked);
  // Si se pidió una página que no existe, se enseña la última que sí (auditoría I4).
  const filters = page === requestedPage ? asked : { ...asked, pagina: page === 1 ? undefined : page };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8">
      <FiltersPanel filters={filters} />
      <section aria-labelledby="resultados" className="space-y-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 id="resultados" className="text-2xl font-bold tracking-tight">
            Anuncios
          </h1>
          <p className="text-sm text-muted" aria-live="polite">
            {total === 1 ? "1 anuncio" : `${total} anuncios`}
          </p>
        </div>
        <form action={saveSearch}>
          <input type="hidden" name="query" value={serializeFilters(filters).slice(1)} />
          <button className="rounded-full border border-brand px-4 py-2 text-sm font-bold text-brand hover:bg-brand-soft">
            Avísame cuando salga algo así
          </button>
        </form>
        {inverted ? (
          <div role="status" data-testid="price-inverted" className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            <p>
              El precio mínimo ({inverted.min} €) es mayor que el máximo ({inverted.max} €), así que no hemos filtrado por precio.
            </p>
            <Link
              href={`/anuncios${serializeFilters({ ...filters, pagina: undefined, precio_min: inverted.max, precio_max: inverted.min })}`}
              className="mt-1 inline-block font-semibold text-brand underline"
            >
              Buscar entre {inverted.max} y {inverted.min} €
            </Link>
          </div>
        ) : null}
        {page !== requestedPage ? (
          <p role="status" className="rounded-2xl bg-surface px-4 py-3 text-sm">
            No hay página {requestedPage}: no hay más anuncios{items.length ? `, así que te enseñamos la última (la ${page})` : ""}.
          </p>
        ) : null}
        {items.length ? <h2 className="sr-only">Resultados</h2> : null}
        {items.length ? (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((l, i) => (
              <li key={l.id}>
                <ListingCard listing={l} priority={i === 0} />
              </li>
            ))}
          </ul>
        ) : (
          <div className="rounded-2xl border border-dashed border-border p-8 text-center">
            <p className="font-medium">No hay anuncios con estos filtros.</p>
            <p className="mt-1 text-sm text-muted">Prueba a ampliar el precio o quitar alguna característica.</p>
            <Link href="/anuncios?zona=es" className="mt-4 inline-block font-medium text-brand underline">
              Ver todos los anuncios
            </Link>
          </div>
        )}
        <Pagination filters={filters} total={total} />
      </section>
    </div>
  );
}
