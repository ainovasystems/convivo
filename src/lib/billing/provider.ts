/**
 * Proveedor de pagos (Stripe, sin SDK). Tres modos:
 *  - `stripe`: hay STRIPE_SECRET_KEY. Una clave real (sk_live_) solo se usa si además
 *    BILLING_ALLOW_LIVE=true: nadie cobra de verdad por accidente.
 *  - `simulated`: sin clave y con BILLING_SIMULATED=true (pruebas): no se mueve dinero.
 *  - `off`: no se pueden guardar tarjetas ni cobrar.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export type BillingMode = "stripe" | "simulated" | "off";

export function billingConfig(env: NodeJS.ProcessEnv = process.env) {
  const key = env.stripekey || env.STRIPE_SECRET_KEY || "";
  const webhookSecret = env.stripewebhook || env.STRIPE_WEBHOOK_SECRET || "";
  const liveBlocked = key.startsWith("sk_live_") && env.BILLING_ALLOW_LIVE !== "true";
  // El modo simulado regalaría planes y daría cargos por cobrados: nunca en producción.
  const simulated = env.BILLING_SIMULATED === "true" && env.VERCEL_ENV !== "production";
  const mode: BillingMode = key ? (liveBlocked ? "off" : "stripe") : simulated ? "simulated" : "off";
  return { key, webhookSecret, mode };
}

/** Error definitivo (tarjeta rechazada…): distinto de no haber podido hablar con Stripe. */
export class PaymentDeclined extends Error {}

type Json = Record<string, unknown> & { id: string };

export async function stripeRequest(
  path: string,
  params?: Record<string, string>,
  idempotencyKey?: string,
  method: "GET" | "POST" | "DELETE" = params ? "POST" : "GET",
): Promise<Json> {
  const { key, mode } = billingConfig();
  if (mode !== "stripe") throw new Error("Stripe no está configurado");
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      ...(params ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body: params ? new URLSearchParams(params).toString() : undefined,
    signal: AbortSignal.timeout(10000),
  });
  const json = (await res.json()) as Json & { error?: { message?: string } };
  if (!res.ok) {
    const message = `Stripe respondió ${res.status}: ${json.error?.message ?? ""}`;
    if (res.status === 402) throw new PaymentDeclined(message);
    throw new Error(message);
  }
  return json;
}

/** Comprueba la firma del webhook (cabecera Stripe-Signature) sobre el cuerpo sin tocar. */
export function verifyStripeSignature(body: string, header: string | null, secret: string, nowSeconds = Date.now() / 1000): boolean {
  if (!header || !secret) return false;
  const parts = header.split(",").map((p) => p.split("=", 2) as [string, string]);
  const timestamp = Number(parts.find(([k]) => k === "t")?.[1]);
  if (!Number.isFinite(timestamp) || Math.abs(nowSeconds - timestamp) > 300) return false;
  const expected = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest();
  return parts
    .filter(([k]) => k === "v1")
    .some(([, v]) => {
      const given = Buffer.from(v ?? "", "hex");
      return given.length === expected.length && timingSafeEqual(given, expected);
    });
}
