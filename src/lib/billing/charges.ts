import { billingConfig, PaymentDeclined, stripeRequest } from "@/lib/billing/provider";
import { createAdminClient } from "@/lib/supabase/admin";

async function paidIntent(customer: string, contractId: string): Promise<string | null> {
  const list = (await stripeRequest(`payment_intents?customer=${encodeURIComponent(customer)}&limit=100`)) as unknown as {
    data: { id: string; status: string; metadata?: { contract_id?: string } }[];
  };
  return list.data.find((i) => i.status === "succeeded" && i.metadata?.contract_id === contractId)?.id ?? null;
}

/**
 * Tarea diaria: cobra las tarifas cuyo día de entrada ha llegado y hace las
 * devoluciones pendientes. Sin proveedor configurado no hace nada.
 */
export async function runFeeCharges() {
  const { mode } = billingConfig();
  const summary = { charged: 0, failed: 0, refunded: 0, errors: 0 };
  if (mode === "off") return summary;
  try {
    summary.refunded += await runPlanRefunds();
  } catch (e) {
    console.error("[cobros]", e);
    summary.errors++;
  }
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
      // Si un cargo anterior se hizo pero no se llegó a anotar, se aprovecha en vez de cobrar otra
      // vez (la clave de idempotencia de Stripe caduca a las 24 horas).
      const done = mode === "stripe" ? await paidIntent(fee.customer_ref, fee.contract_id) : null;
      if (done) {
        ref = done;
      } else if (mode === "stripe") {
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

/** Devuelve lo que toque de los planes de los que se ha desistido. */
export async function runPlanRefunds(): Promise<number> {
  const { mode } = billingConfig();
  if (mode === "off") return 0;
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("plan_refunds_due");
  if (error) throw error;
  let done = 0;
  for (const plan of data ?? []) {
    if (mode === "stripe" && plan.refund_cents > 0 && plan.payment_ref) {
      await stripeRequest(
        "refunds",
        { payment_intent: plan.payment_ref, amount: String(plan.refund_cents) },
        `plan-refund-${plan.plan_id}`,
      );
    }
    const { error: e } = await admin.rpc("record_plan_refund", { p_plan_id: plan.plan_id });
    if (e) throw e;
    done++;
  }
  return done;
}
