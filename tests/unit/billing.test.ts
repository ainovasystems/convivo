import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

import { billingConfig, PaymentDeclined, stripeRequest, verifyStripeSignature } from "@/lib/billing/provider";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("proveedor de pagos", () => {
  const env = (v: Record<string, string>) => v as unknown as NodeJS.ProcessEnv;

  it("sin clave no cobra, y una clave real exige permiso expreso", () => {
    expect(billingConfig(env({})).mode).toBe("off");
    expect(billingConfig(env({ BILLING_SIMULATED: "true" })).mode).toBe("simulated");
    expect(billingConfig(env({ BILLING_SIMULATED: "true", VERCEL_ENV: "production" })).mode).toBe("off");
    expect(billingConfig(env({ STRIPE_SECRET_KEY: "sk_test_x" })).mode).toBe("stripe");
    expect(billingConfig(env({ STRIPE_SECRET_KEY: "sk_live_x" })).mode).toBe("off");
    expect(billingConfig(env({ STRIPE_SECRET_KEY: "sk_live_x", BILLING_ALLOW_LIVE: "true" })).mode).toBe("stripe");
  });

  it("solo acepta webhooks con firma válida y reciente", () => {
    const body = '{"type":"x"}';
    const sig = (t: number, secret = "whsec") => `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${body}`).digest("hex")}`;
    expect(verifyStripeSignature(body, sig(1000), "whsec", 1100)).toBe(true);
    expect(verifyStripeSignature(body, sig(1000, "otro"), "whsec", 1100)).toBe(false);
    expect(verifyStripeSignature(`${body} `, sig(1000), "whsec", 1100)).toBe(false);
    expect(verifyStripeSignature(body, sig(1000), "whsec", 2000)).toBe(false);
    expect(verifyStripeSignature(body, null, "whsec", 1000)).toBe(false);
    expect(verifyStripeSignature(body, sig(1000, ""), "", 1000)).toBe(false);
  });

  it("distingue una tarjeta rechazada de un fallo de comunicación", async () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_x");
    vi.stubGlobal("fetch", async () => new Response('{"error":{"message":"declined"}}', { status: 402 }));
    await expect(stripeRequest("payment_intents", {})).rejects.toBeInstanceOf(PaymentDeclined);
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 500 }));
    await expect(stripeRequest("payment_intents", {})).rejects.not.toBeInstanceOf(PaymentDeclined);
  });
});
