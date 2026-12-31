import { resolveFee, setCharging } from "@/app/admin/billing-actions";
import { formatPrice } from "@/lib/billing/queries";
import { createClient } from "@/lib/supabase/server";

/** Comunidades donde intermediar exige inscribirse antes (investigación pendiente de abogado). */
const NEEDS_AGENT_REGISTRY = ["ES-CT", "ES-VC", "ES-IB"];

/** Encender el cobro por comunidad. Los cargos reales exigen además una clave real y BILLING_ALLOW_LIVE. */
export async function BillingAdmin() {
  const supabase = await createClient();
  const { data: regions } = await supabase.from("billing_regions").select("code, name, charging_active").order("name");
  const { data: review } = await supabase.rpc("admin_fees_in_review");
  const { data: channels } = await supabase.rpc("admin_landlord_channels");
  const active = (regions ?? []).filter((r) => r.charging_active).length;
  return (
    <section aria-labelledby="cobros" className="space-y-3">
      <h2 id="cobros" className="text-lg font-semibold">
        Cobros ({active ? `${active} comunidades con cobro` : "todo gratis"})
      </h2>
      <details className="rounded-2xl border border-border p-4">
        <summary className="cursor-pointer text-sm font-semibold">Encender o apagar el cobro por comunidad</summary>
        <ul className="mt-3 space-y-2 text-sm">
          {(regions ?? []).map((r) => (
            <li key={r.code} className="flex items-center justify-between gap-3">
              <span>
                {r.name}: <strong>{r.charging_active ? "cobrando" : "gratis"}</strong>
                {NEEDS_AGENT_REGISTRY.includes(r.code) ? (
                  <span className="block text-muted">Exige registro de agente inmobiliario: no la actives sin estar inscrito.</span>
                ) : null}
              </span>
              <form action={setCharging}>
                <input type="hidden" name="code" value={r.code} />
                <input type="hidden" name="active" value={r.charging_active ? "" : "1"} />
                <button className="font-semibold text-brand underline">{r.charging_active ? "Dejar de cobrar" : "Empezar a cobrar"}</button>
              </form>
            </li>
          ))}
        </ul>
      </details>
      {channels?.length ? (
        <p className="text-sm text-muted">
          Propietarios con anuncio, según el enlace por el que llegaron: {channels.map((ch) => `${ch.channel} (${ch.landlords})`).join(", ")}.
        </p>
      ) : null}
      {(review ?? []).map((f) => (
        <div key={f.contract_id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-border p-3 text-sm">
          <span>
            {f.landlord_name} · segunda vivienda realquilada · {formatPrice(f.amount_cents)}
          </span>
          {[true, false].map((charge) => (
            <form key={String(charge)} action={resolveFee}>
              <input type="hidden" name="contractId" value={f.contract_id} />
              <input type="hidden" name="charge" value={charge ? "1" : ""} />
              <button className="font-semibold text-brand underline">{charge ? "Cobrar" : "No cobrar"}</button>
            </form>
          ))}
        </div>
      ))}
    </section>
  );
}
