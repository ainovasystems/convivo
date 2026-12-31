import { chooseRegion } from "@/app/zona/actions";
import { REGIONS } from "@/lib/regions";

/** Elegir comunidad autónoma. Formulario sin JavaScript: cada zona es un botón. */
export function RegionPicker({ current }: { current?: string }) {
  return (
    <section aria-labelledby="elige-zona" className="space-y-4">
      <div>
        <h2 id="elige-zona" className="text-2xl font-extrabold">
          ¿Dónde buscas?
        </h2>
        <p className="text-sm text-muted">Las normas del alquiler cambian según dónde está la vivienda. Puedes cambiar de zona cuando quieras.</p>
      </div>
      <form action={chooseRegion} className="flex flex-wrap gap-2">
        {[...REGIONS, { code: "es", name: "Toda España" }].map((r) => (
          <button
            key={r.code}
            type="submit"
            name="zona"
            value={r.code}
            aria-pressed={current === r.code}
            className="min-h-11 rounded-full border border-border px-4 text-sm font-semibold hover:border-brand hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand aria-pressed:border-brand aria-pressed:bg-brand aria-pressed:text-brand-foreground"
          >
            {r.name}
          </button>
        ))}
      </form>
    </section>
  );
}
