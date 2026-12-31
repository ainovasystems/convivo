import { saveCard } from "@/app/cuenta/billing-actions";
import { billingConfig } from "@/lib/billing/provider";

export function SaveCardButton({ back, hasCard }: { back: string; hasCard: boolean }) {
  if (billingConfig().mode === "off") {
    return <p className="text-sm text-muted">El pago con tarjeta todavía no está activado.</p>;
  }
  return (
    <form action={saveCard}>
      <input type="hidden" name="back" value={back} />
      <button className="rounded-full border border-brand px-4 py-2 text-sm font-bold text-brand hover:bg-brand-soft">
        {hasCard ? "Cambiar tarjeta" : "Guardar tarjeta"}
      </button>
    </form>
  );
}
