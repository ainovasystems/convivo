import Link from "next/link";

import { buyPlan } from "@/app/cuenta/billing-actions";
import { SaveCardButton } from "@/components/billing/save-card-button";
import { WithdrawPlanButton } from "@/components/billing/contract-fee-box";
import { PLAN_CONSENT_LABEL } from "@/lib/billing/consent";
import { FEE_STATUS_LABELS, formatPrice, getMyBilling } from "@/lib/billing/queries";

/** «Pagos a Hommie» en «Mi cuenta»: solo afecta a quien arrienda. */
export async function BillingSection({ userId }: { userId: string }) {
  const b = await getMyBilling(userId);
  if (!b.prices) return null;
  return (
    <section id="pagos" aria-labelledby="pagos-titulo" className="scroll-mt-20 space-y-3 rounded-3xl border border-border bg-background p-5 shadow-[var(--shadow-card)]">
      <h2 id="pagos-titulo" className="text-lg font-bold">
        Pagos a Hommie
      </h2>
      <p className="text-sm text-muted">
        Si buscas casa no pagas nunca. Quien arrienda paga {formatPrice(b.prices.room_cents)} por contrato de habitación y{" "}
        {formatPrice(b.prices.flat_cents)} por contrato de piso (IVA incluido), el día de entrada.
        {b.chargingSomewhere ? "" : " Ahora mismo es gratis: estamos en pruebas."}
      </p>
      <p className="text-sm">{b.card ? `Tarjeta guardada: ${b.card.brand ?? "tarjeta"} terminada en ${b.card.last4}.` : "No tienes ninguna tarjeta guardada."}</p>
      <SaveCardButton back="/cuenta" hasCard={Boolean(b.card)} />

      {b.fees.length ? (
        <ul className="space-y-1 text-sm">
          {b.fees.map((f) => (
            <li key={f.contract_id}>
              <Link href={`/contratos/${f.contract_id}`} className="text-brand underline">
                Contrato
              </Link>{" "}
              · {formatPrice(f.amount_cents)} · {FEE_STATUS_LABELS[f.status] ?? f.status}
            </li>
          ))}
        </ul>
      ) : null}

      {b.chargingSomewhere && b.listings.length ? (
        <form action={buyPlan} className="space-y-2 border-t border-border pt-3">
          <p className="text-sm">
            <strong>Plan Casero, {formatPrice(b.prices.plan_cents)} al año:</strong> una vivienda, contratos y cambios de inquilino sin
            límite. Compensa a partir de tres habitaciones. No se renueva solo.
          </p>
          <label htmlFor="plan-listing" className="text-sm font-medium">
            Vivienda
          </label>
          <select id="plan-listing" name="listingId" className="block w-full rounded-xl border border-border bg-background px-3 py-2 text-sm">
            {b.listings.map((l) => (
              <option key={l.id} value={l.id}>
                {l.title}
              </option>
            ))}
          </select>
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" name="consent" value="1" required className="mt-0.5 size-5 accent-[var(--brand)]" />
            <span>{PLAN_CONSENT_LABEL}</span>
          </label>
          <button className="rounded-full bg-brand px-4 py-2 text-sm font-bold text-brand-foreground">
            Contratar el Plan Casero con obligación de pago
          </button>
        </form>
      ) : null}
      {b.plans.map((plan) => (
        <div key={plan.id} className="space-y-2 border-t border-border pt-3">
          <p className="text-sm font-semibold text-brand-strong">Tienes el Plan Casero activo.</p>
          {withinWithdrawal(plan.starts_at) ? <WithdrawPlanButton planId={plan.id} /> : null}
        </div>
      ))}
    </section>
  );
}

function withinWithdrawal(startsAt: string) {
  return Date.now() <= new Date(startsAt).getTime() + 14 * 86_400_000;
}
