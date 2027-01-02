"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth";
import { runPlanRefunds } from "@/lib/billing/charges";
import { CONSENT_VERSION } from "@/lib/billing/consent";
import { paymentCustomer } from "@/lib/billing/customer";
import { billingConfig, stripeRequest } from "@/lib/billing/provider";
import { formatPrice } from "@/lib/billing/queries";
import { emailUser } from "@/lib/email/notify";
import { planConfirmationEmail, planWithdrawalEmail } from "@/lib/email/templates";
import { getSiteUrl } from "@/lib/site-url";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type BillingResult = { ok: boolean; message?: string };

const uuid = z.uuid();

/** Vuelta segura tras el pago: solo rutas propias. */
const safeReturn = (path: unknown) => (typeof path === "string" && /^\/(cuenta|contratos\/[0-9a-f-]{36})$/.test(path) ? path : "/cuenta");

export async function saveCard(formData: FormData): Promise<void> {
  const back = safeReturn(formData.get("back"));
  const user = await getCurrentUser();
  if (!user) redirect(`/entrar?next=${back}`);
  const { mode } = billingConfig();
  if (mode === "simulated") {
    const { error } = await createAdminClient().from("billing_cards").upsert({
      user_id: user.id,
      customer_ref: "simulado",
      payment_method_ref: "simulado",
      brand: "prueba",
      last4: "4242",
      saved_at: new Date().toISOString(),
    });
    if (error) throw error;
    redirect(`${back}?tarjeta=1`);
  }
  if (mode !== "stripe") redirect(`${back}?pago=no`);
  const site = await getSiteUrl();
  const customer = await paymentCustomer(user.id, user.email ?? "");
  const session = await stripeRequest("checkout/sessions", {
    mode: "setup",
    customer,
    "payment_method_types[0]": "card",
    "metadata[user_id]": user.id,
    success_url: `${site}${back}?tarjeta=1`,
    cancel_url: `${site}${back}`,
  });
  redirect(String(session.url));
}

export async function buyPlan(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) redirect("/entrar?next=/cuenta");
  const listingId = uuid.safeParse(formData.get("listingId"));
  if (!listingId.success) redirect("/cuenta");
  const supabase = await createClient();
  const [{ data: listing }, { data: prices }] = await Promise.all([
    supabase.from("listings").select("id").eq("id", listingId.data).eq("owner_id", user.id).maybeSingle(),
    supabase.from("billing_prices").select("plan_cents").single(),
  ]);
  if (!listing || !prices) redirect("/cuenta");
  if (formData.get("consent") !== "1") redirect("/cuenta#pagos");
  const { mode } = billingConfig();
  if (mode !== "off") {
    const { error } = await createAdminClient().from("billing_consents").insert({
      user_id: user.id,
      kind: "plan",
      listing_id: listing.id,
      amount_cents: prices.plan_cents,
      text_version: CONSENT_VERSION,
    });
    if (error) throw error;
  }
  if (mode === "simulated") {
    const { error } = await createAdminClient().rpc("activate_plan", {
      p_user_id: user.id,
      p_listing_id: listing.id,
      p_payment_ref: `simulado-${listing.id}-${Date.now()}`,
    });
    if (error) throw error;
    const url = `${await getSiteUrl()}/cuenta`;
    await emailUser(user.id, () => planConfirmationEmail({ amount: formatPrice(prices.plan_cents), url }));
    redirect("/cuenta?plan=1");
  }
  if (mode !== "stripe") redirect("/cuenta?pago=no");
  const site = await getSiteUrl();
  // Pago único de un año: no se renueva solo.
  const session = await stripeRequest("checkout/sessions", {
    mode: "payment",
    customer_email: user.email ?? "",
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "eur",
    "line_items[0][price_data][unit_amount]": String(prices.plan_cents),
    "line_items[0][price_data][product_data][name]": "Plan Casero de Hommie (un año, una vivienda)",
    "metadata[user_id]": user.id,
    "metadata[listing_id]": listing.id,
    success_url: `${site}/cuenta?plan=1`,
    cancel_url: `${site}/cuenta`,
  });
  redirect(String(session.url));
}

export async function answerPilotFee(contractId: string, wouldPay: boolean): Promise<BillingResult> {
  if (!uuid.safeParse(contractId).success) return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase.rpc("answer_pilot_fee", { p_contract_id: contractId, p_would_pay: wouldPay === true });
  return error ? { ok: false, message: "No se ha podido guardar." } : { ok: true, message: "Gracias, anotado." };
}

export async function reportNoEntry(contractId: string): Promise<BillingResult> {
  if (!uuid.safeParse(contractId).success) return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase.rpc("report_no_entry", { p_contract_id: contractId });
  return error ? { ok: false, message: error.message } : { ok: true, message: "Avisado. Falta que la otra parte lo confirme." };
}

export async function answerNoEntry(contractId: string, didNotEnter: boolean): Promise<BillingResult> {
  if (!uuid.safeParse(contractId).success) return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase.rpc("answer_no_entry", { p_contract_id: contractId, p_did_not_enter: didNotEnter === true });
  return error ? { ok: false, message: error.message } : { ok: true, message: "Respuesta guardada." };
}

/** Desistir del Plan Casero (14 días). La devolución se intenta ya; si falla, la repite la tarea diaria. */
export async function withdrawPlan(planId: string): Promise<BillingResult> {
  if (!uuid.safeParse(planId).success) return { ok: false };
  const user = await getCurrentUser();
  if (!user) return { ok: false };
  const supabase = await createClient();
  const { data: refund, error } = await supabase.rpc("withdraw_plan", { p_plan_id: planId });
  if (error) return { ok: false, message: error.message };
  try {
    await runPlanRefunds();
  } catch (e) {
    console.error("[cobros] devolución del plan pendiente", e instanceof Error ? e.message : e);
  }
  const url = `${await getSiteUrl()}/cuenta`;
  await emailUser(user.id, () => planWithdrawalEmail({ refund: formatPrice(refund ?? 0), url }));
  revalidatePath("/cuenta");
  return { ok: true, message: `Desistimiento registrado. Te devolvemos ${formatPrice(refund ?? 0)}.` };
}
