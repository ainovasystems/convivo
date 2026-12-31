import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { deleteSearch, setSearchEmail } from "@/app/mis-alertas/actions";
import { getCurrentUser } from "@/lib/auth";
import { serializeFilters, type ListingFilters } from "@/lib/listings/filters";
import { searchLabel } from "@/lib/searches/filters";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Mis alertas", robots: { index: false } };

type Props = { searchParams: Promise<{ guardada?: string; error?: string }> };

export default async function AlertsPage({ searchParams }: Props) {
  const { guardada, error } = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect("/entrar?next=/mis-alertas");
  const supabase = await createClient();
  const { data } = await supabase.from("saved_searches").select("id, filters, email").order("created_at", { ascending: false });
  const searches = data ?? [];

  return (
    <div className="mx-auto max-w-2xl space-y-5 px-4 py-8">
      <h1 className="text-2xl font-bold tracking-tight">Mis alertas</h1>
      <p className="text-muted">Te avisamos cuando se publique un anuncio que encaje, como mucho 5 veces al día.</p>
      {guardada ? (
        <p role="status" className="rounded-2xl bg-surface px-4 py-3 text-sm">
          Alerta guardada.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-950">
          {error === "limite" ? "Puedes guardar hasta 10 alertas. Borra alguna para añadir otra." : "No hemos podido guardar la alerta."}
        </p>
      ) : null}
      {searches.length ? (
        <ul className="space-y-3">
          {searches.map((s) => {
            const filters = s.filters as ListingFilters;
            const label = searchLabel(filters);
            return (
              <li key={s.id} className="space-y-2 rounded-2xl border border-border p-4">
                <Link href={`/anuncios${serializeFilters(filters)}`} className="font-semibold text-brand underline">
                  {label}
                </Link>
                <p className="text-sm text-muted">{s.email ? "Aviso en Hommie y por email." : "Aviso solo en Hommie."}</p>
                <div className="flex flex-wrap gap-3">
                  <form action={setSearchEmail}>
                    <input type="hidden" name="id" value={s.id} />
                    <input type="hidden" name="email" value={s.email ? "0" : "1"} />
                    <button className="rounded-full border border-border px-4 py-2 text-sm font-semibold hover:border-brand">
                      {s.email ? "Quitar emails" : "Avisarme también por email"}
                    </button>
                  </form>
                  <form action={deleteSearch}>
                    <input type="hidden" name="id" value={s.id} />
                    <button className="rounded-full border border-border px-4 py-2 text-sm font-semibold hover:border-brand" aria-label={`Borrar la alerta ${label}`}>
                      Borrar
                    </button>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p>
          No tienes ninguna.{" "}
          <Link href="/anuncios" className="font-semibold text-brand underline">
            Busca y pulsa «Avísame cuando salga algo así»
          </Link>
          .
        </p>
      )}
    </div>
  );
}
