import { createClient } from "@/lib/supabase/server";

export function formatPrice(cents: number) {
  return new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);
}

/** Tarjeta, planes y tarifas de quien arrienda, para «Mi cuenta». */
export async function getMyBilling(userId: string) {
  const supabase = await createClient();
  const [card, plans, fees, listings, prices, regions] = await Promise.all([
    supabase.from("billing_cards").select("brand, last4").eq("user_id", userId).maybeSingle(),
    supabase.from("billing_plans").select("id, listing_id, starts_at, ends_at").eq("user_id", userId).gt("ends_at", new Date().toISOString()),
    supabase.from("contract_fees").select("contract_id, amount_cents, status, charge_on").eq("landlord_id", userId).order("created_at", { ascending: false }),
    supabase.from("listings").select("id, title").eq("owner_id", userId).in("status", ["active", "paused"]).neq("kind", "seeking"),
    supabase.from("billing_prices").select("room_cents, flat_cents, plan_cents").single(),
    supabase.from("billing_regions").select("code").eq("charging_active", true),
  ]);
  return {
    card: card.data,
    plans: plans.data ?? [],
    fees: fees.data ?? [],
    listings: listings.data ?? [],
    prices: prices.data,
    chargingSomewhere: (regions.data ?? []).length > 0,
  };
}

/** Lo que afecta a un contrato: para quien arrienda, el precio; para la otra parte, solo confirmar que no entró. */
export async function getContractFee(contractId: string) {
  const supabase = await createClient();
  const [fee, preview, card] = await Promise.all([
    supabase
      .from("contract_fees")
      .select("amount_cents, status, charge_on, would_pay, no_entry_reported_at, no_entry_confirmed_at")
      .eq("contract_id", contractId)
      .maybeSingle(),
    supabase.rpc("contract_fee_preview", { p_contract_id: contractId }),
    supabase.from("billing_cards").select("brand, last4").maybeSingle(),
  ]);
  return { fee: fee.data, preview: preview.data?.[0] ?? null, card: card.data };
}
export type ContractFee = Awaited<ReturnType<typeof getContractFee>>;

export const FEE_STATUS_LABELS: Record<string, string> = {
  pilot: "Gratis (piloto)",
  plan: "Cubierto por tu Plan Casero",
  sublet: "Gratis (realquiler de tu vivienda)",
  review: "En revisión",
  pending: "Se cobrará el día de entrada",
  paid: "Cobrado",
  failed: "No se pudo cobrar",
  waived: "Perdonado",
  void: "Anulado",
  refund_due: "Devolución en curso",
  refunded: "Devuelto",
};
