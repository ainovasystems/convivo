import { beforeEach, describe, expect, it, vi } from "vitest";

const saved: { customer_ref: string }[] = [];
const upsert = vi.fn(async () => ({ error: null }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: saved[0] ?? null, error: null }) }) }),
      upsert,
    }),
  }),
}));
const stripeRequest = vi.fn();
vi.mock("@/lib/billing/provider", () => ({ stripeRequest }));

const { paymentCustomer } = await import("@/lib/billing/customer");

beforeEach(() => {
  saved.length = 0;
  stripeRequest.mockReset();
  upsert.mockClear();
});

describe("un solo cliente de pago por persona", () => {
  it("crea el cliente la primera vez y lo guarda", async () => {
    stripeRequest.mockResolvedValueOnce({ id: "cus_1" });
    expect(await paymentCustomer("u1", "a@convivo.test")).toBe("cus_1");
    expect(upsert).toHaveBeenCalledWith({ user_id: "u1", customer_ref: "cus_1" });
    expect(stripeRequest.mock.calls[0][2]).toBe("customer-u1");
  });

  it("reutiliza el que ya tiene", async () => {
    saved.push({ customer_ref: "cus_1" });
    stripeRequest.mockResolvedValueOnce({ id: "cus_1" });
    expect(await paymentCustomer("u1", "a@convivo.test")).toBe("cus_1");
    expect(stripeRequest).toHaveBeenCalledTimes(1);
    expect(upsert).not.toHaveBeenCalled();
  });

  it("si ya no existe crea otro, y ante un fallo pasajero no duplica", async () => {
    saved.push({ customer_ref: "cus_viejo" });
    stripeRequest.mockRejectedValueOnce(new Error("Stripe respondió 404: No such customer")).mockResolvedValueOnce({ id: "cus_2" });
    expect(await paymentCustomer("u1", "a@convivo.test")).toBe("cus_2");

    stripeRequest.mockReset().mockRejectedValueOnce(new Error("Stripe respondió 500: "));
    await expect(paymentCustomer("u1", "a@convivo.test")).rejects.toThrow(/500/);
    expect(stripeRequest).toHaveBeenCalledTimes(1);
  });
});
