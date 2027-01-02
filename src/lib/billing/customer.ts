import { stripeRequest } from "@/lib/billing/provider";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * El cliente de Stripe de una persona: siempre el mismo, aunque deje un pago a medias. Si el
 * guardado ya no vale (borrado, o de las claves de prueba), se crea otro.
 */
export async function paymentCustomer(userId: string, email: string): Promise<string> {
  const admin = createAdminClient();
  const { data: saved, error } = await admin.from("billing_customers").select("customer_ref").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  if (saved) {
    try {
      const customer = await stripeRequest(`customers/${encodeURIComponent(saved.customer_ref)}`);
      if (!customer.deleted) return saved.customer_ref;
    } catch (e) {
      // Solo «no existe» permite crear otro: ante un fallo pasajero no se duplica.
      if (!isMissing(e)) throw e;
    }
  }
  const customer = await stripeRequest(
    "customers",
    { email, "metadata[user_id]": userId },
    saved ? undefined : `customer-${userId}`,
  );
  const { error: saveError } = await admin.from("billing_customers").upsert({ user_id: userId, customer_ref: customer.id });
  if (saveError) throw saveError;
  return customer.id;
}

export const isMissing = (e: unknown) => e instanceof Error && e.message.startsWith("Stripe respondió 404");
