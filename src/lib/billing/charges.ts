import { billingConfig, PaymentDeclined, stripeRequest } from "@/lib/billing/provider";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Tarea diaria: cobra las tarifas cuyo día de entrada ha llegado y hace las
 * devoluciones pendientes. Sin proveedor configurado no hace nada.
 */
export async function runFeeCharges() {
  const { mode } = billingConfig();
  const summary = { charged: 0, failed: 0, refunded: 0, errors: 0 };
  if (mode === "off") return summary;
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("fees_due");
  if (error) throw error;
  const record = async (contractId: string, outcome: "paid" | "failed" | "refunded", ref?: string) => {
    const { error: e } = await admin.rpc("record_fee_result", { p_contract_id: contractId, p_outcome: outcome, p_payment_ref: ref });
    if (e) throw e;
  };
  for (const fee of data ?? []) {
    try {
      if (fee.status === "refund_due") {
        // Sin referencia de pago no hay nada que devolver por el proveedor.
        if (mode === "stripe" && fee.payment_ref) {
          await stripeRequest("refunds", { payment_intent: fee.payment_ref }, `refund-${fee.contract_id}`);
        }
        await record(fee.contract_id, "refunded");
        summary.refunded++;
        continue;
      }
      if (!fee.payment_method_ref) {
        await record(fee.contract_id, "failed");
        summary.failed++;
        continue;
      }
      let ref = "simulado";
      if (mode === "stripe") {
        const intent = await stripeRequest(
          "payment_intents",
          {
            amount: String(fee.amount_cents),
            currency: "eur",
            customer: fee.customer_ref,
            payment_method: fee.payment_method_ref,
            off_session: "true",
            confirm: "true",
            description: "Tarifa de Hommie por contrato de alquiler",
            "metadata[contract_id]": fee.contract_id,
          },
          `fee-${fee.contract_id}-${fee.attempts}`,
        );
        if (intent.status !== "succeeded") throw new PaymentDeclined(`Cargo sin completar: ${String(intent.status)}`);
        ref = intent.id;
      }
      await record(fee.contract_id, "paid", ref);
      summary.charged++;
    } catch (e) {
      if (e instanceof PaymentDeclined) {
        await record(fee.contract_id, "failed");
        summary.failed++;
      } else {
        // No se sabe qué pasó: se queda pendiente y se reintenta con la misma clave de idempotencia.
        console.error("[cobros]", e);
        summary.errors++;
      }
    }
  }
  return summary;
}
