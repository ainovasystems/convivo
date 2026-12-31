import { z } from "zod";

import { billingConfig, stripeRequest, verifyStripeSignature } from "@/lib/billing/provider";
import { formatPrice } from "@/lib/billing/queries";
import { emailUser } from "@/lib/email/notify";
import { planConfirmationEmail } from "@/lib/email/templates";
import { getSiteUrl } from "@/lib/site-url";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const event = z.object({
  type: z.string(),
  data: z.object({
    object: z.object({
      id: z.string(),
      mode: z.string().optional(),
      payment_status: z.string().optional(),
      setup_intent: z.string().nullish(),
      payment_intent: z.string().nullish(),
      customer: z.string().nullish(),
      metadata: z.record(z.string(), z.string()).nullish(),
    }),
  }),
});

/** Stripe avisa de que se guardó una tarjeta o se pagó un Plan Casero. Solo con firma válida. */
export async function POST(request: Request) {
  const body = await request.text();
  const { webhookSecret } = billingConfig();
  if (!verifyStripeSignature(body, request.headers.get("stripe-signature"), webhookSecret)) {
    return new Response("Firma no válida", { status: 400 });
  }
  const parsed = event.safeParse(JSON.parse(body));
  if (!parsed.success || parsed.data.type !== "checkout.session.completed") return Response.json({ ok: true });
  const session = parsed.data.data.object;
  const userId = z.uuid().safeParse(session.metadata?.user_id);
  if (!userId.success) return Response.json({ ok: true });
  const admin = createAdminClient();

  if (session.mode === "setup" && session.setup_intent && session.customer) {
    const intent = await stripeRequest(`setup_intents/${session.setup_intent}?expand[]=payment_method`);
    const method = intent.payment_method as { id: string; card?: { brand?: string; last4?: string } };
    const { error } = await admin.from("billing_cards").upsert({
      user_id: userId.data,
      customer_ref: session.customer,
      payment_method_ref: method.id,
      brand: method.card?.brand ?? null,
      last4: method.card?.last4 ?? null,
      saved_at: new Date().toISOString(),
    });
    if (error) throw error;
  } else if (session.mode === "payment" && session.payment_status === "paid") {
    const listingId = z.uuid().safeParse(session.metadata?.listing_id);
    if (listingId.success) {
      const { error } = await admin.rpc("activate_plan", {
        p_user_id: userId.data,
        p_listing_id: listingId.data,
        p_payment_ref: session.payment_intent ?? session.id,
      });
      if (error) throw error;
      const url = `${await getSiteUrl()}/cuenta`;
      const { data: prices } = await admin.from("billing_prices").select("plan_cents").single();
      await emailUser(userId.data, () => planConfirmationEmail({ amount: formatPrice(prices?.plan_cents ?? 0), url }));
    }
  }
  return Response.json({ ok: true });
}
