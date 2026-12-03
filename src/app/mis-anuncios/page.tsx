import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { MyListingActions } from "@/components/listings/my-listing-actions";
import { getCurrentUser } from "@/lib/auth";
import { formatShortDate, KIND_LABELS, priceText, STATUS_LABELS, type ListingStatus } from "@/lib/listings/options";
import { getMyListingsWithArchive } from "@/lib/listings/queries";
import { daysLeftText, listingRuleIssues, rulesDeadlineState } from "@/lib/listings/rdl";
import { madridToday } from "@/lib/contracts/deposit-tracking";

export const metadata: Metadata = { title: "Mis anuncios", robots: { index: false } };

const STATUS_STYLE: Record<ListingStatus, string> = {
  draft: "bg-border text-foreground",
  active: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100",
  paused: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-100",
  closed: "bg-border text-muted",
};

export default async function MyListingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/entrar?next=/mis-anuncios");
  const { listings, archived } = await getMyListingsWithArchive(user.id);

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:py-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Mis anuncios</h1>
        <Link href="/publicar" className="rounded-full bg-brand px-4 py-2.5 font-medium text-brand-foreground hover:bg-brand-strong">
          Publicar anuncio
        </Link>
      </div>
      {listings.length ? (
        <ul className="space-y-3">
          {listings.map((l) => {
            // RDL 29/2026 (bloque 3): un publicado anterior a las normas tiene 15 días para completarse; después no se ve.
            const deadline = l.status === "active" ? rulesDeadlineState(l.rules_deadline) : null;
            return (
            <li key={l.id} className="space-y-3 rounded-2xl border border-border bg-background p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm text-muted">{KIND_LABELS[l.kind]}</p>
                  {l.status === "draft" ? (
                    <p className="font-semibold">{l.title || "Borrador sin título"}</p>
                  ) : (
                    <Link href={`/anuncios/${l.id}`} className="font-semibold hover:text-brand">
                      {l.title}
                    </Link>
                  )}
                  <p className="text-sm text-muted">
                    {[l.city, priceText(l)].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <span className={"rounded-full px-2.5 py-1 text-xs font-semibold " + (deadline?.hidden ? STATUS_STYLE.paused : STATUS_STYLE[l.status])}>
                  {deadline?.hidden ? "Oculto" : STATUS_LABELS[l.status]}
                </span>
              </div>
              {deadline && l.rules_deadline ? (
                <p role="note" className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
                  {deadline.hidden
                    ? `No se ve en Hommie desde el ${formatShortDate(madridToday(new Date(l.rules_deadline)))} porque no cumple las normas de publicación. Edítalo para que vuelva a verse: `
                    : `${daysLeftText(deadline.daysLeft)} para completarlo (hasta el ${formatShortDate(madridToday(new Date(l.rules_deadline)))}). Después dejará de verse hasta que lo completes: `}
                  {listingRuleIssues(l).join(" ")}
                </p>
              ) : null}
              {l.status === "paused" && listingRuleIssues(l).length ? (
                // RDL 29/2026: un pausado que no cumple las normas (p. ej., pausado al entrar en vigor) dice qué corregir.
                <p role="note" className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
                  No cumple las normas de publicación. Edítalo para volver a publicarlo: {listingRuleIssues(l).join(" ")}
                </p>
              ) : null}
              <MyListingActions id={l.id} status={l.status} title={l.title || "borrador"} />
            </li>
            );
          })}
        </ul>
      ) : (
        <div className="rounded-2xl border border-dashed border-border p-8 text-center">
          <p className="font-medium">{archived.length ? "No tienes anuncios en la lista." : "Todavía no has publicado nada."}</p>
          <p className="mt-1 text-sm text-muted">Publica una habitación, un piso o cuenta lo que buscas.</p>
        </div>
      )}
      {archived.length ? (
        <details className="rounded-2xl border border-border p-4" data-testid="archived-listings">
          <summary className="cursor-pointer font-semibold">Archivados ({archived.length})</summary>
          <p className="mt-2 text-sm text-muted">
            Anuncios cerrados que has quitado de la lista. Siguen existiendo tal cual, igual que sus contratos y reseñas.
          </p>
          <ul className="mt-3 space-y-3">
            {archived.map((l) => (
              <li key={l.id} className="space-y-2 rounded-2xl bg-surface p-3">
                <div>
                  <p className="text-sm text-muted">{KIND_LABELS[l.kind]}</p>
                  <Link href={`/anuncios/${l.id}`} className="font-semibold hover:text-brand">
                    {l.title}
                  </Link>
                </div>
                <MyListingActions id={l.id} status={l.status} title={l.title} archived />
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
