import { isMissing } from "@/lib/billing/customer";
import { billingConfig, stripeRequest } from "@/lib/billing/provider";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Borra los datos de pago (en Stripe y aquí) de las cuentas ya borradas a las que no les quede
 * nada por cobrar. Se llama al borrar la cuenta y en la tarea diaria. Devuelve cuántas.
 */
export async function forgetDeletedPayments(userId?: string): Promise<number> {
  const { mode } = billingConfig();
  // Sin proveedor no se puede borrar allí: se conserva la referencia para hacerlo después.
  if (mode === "off") return 0;
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("billing_forget_due");
  if (error) throw error;
  let done = 0;
  for (const row of data ?? []) {
    if (userId && row.user_id !== userId) continue;
    try {
      if (mode === "stripe" && row.customer_ref && row.customer_ref !== "simulado") {
        try {
          // Borrar el cliente borra también su tarjeta.
          await stripeRequest(`customers/${encodeURIComponent(row.customer_ref)}`, undefined, undefined, "DELETE");
        } catch (e) {
          if (!isMissing(e)) throw e;
        }
      }
      for (const table of ["billing_cards", "billing_customers"] as const) {
        const { error: e } = await admin.from(table).delete().eq("user_id", row.user_id);
        if (e) throw e;
      }
      done++;
    } catch (e) {
      console.error("[cobros] no se pudo borrar el cliente de pago", e instanceof Error ? e.message : e);
    }
  }
  return done;
}
