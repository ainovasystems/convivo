import { billingConfig, stripeRequest } from "@/lib/billing/provider";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Antes de borrar una cuenta: borra su cliente en Stripe (con él, la tarjeta), salvo que quede por
 * cobrar un contrato firmado. Un fallo del proveedor no impide borrar la cuenta.
 */
export async function forgetPaymentCustomer(userId: string) {
  if (billingConfig().mode !== "stripe") return;
  try {
    const admin = createAdminClient();
    const { data: card } = await admin.from("billing_cards").select("customer_ref").eq("user_id", userId).maybeSingle();
    if (!card) return;
    const { count } = await admin
      .from("contract_fees")
      .select("contract_id, contracts!inner(status)", { count: "exact", head: true })
      .eq("landlord_id", userId)
      .in("status", ["pending", "failed"])
      .eq("contracts.status", "signed");
    if (count) return;
    await stripeRequest(`customers/${encodeURIComponent(card.customer_ref)}`, undefined, undefined, "DELETE");
  } catch (e) {
    console.error("[cobros] no se pudo borrar el cliente de pago", e instanceof Error ? e.message : e);
  }
}
