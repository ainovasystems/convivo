import "server-only";

import type { PartyDetails, PartyRole } from "@/lib/contracts/parties";
import { contractTermsSchema, suggestedKind, type ContractKind, type ContractTerms } from "@/lib/contracts/schema";
import { RULE_KEYS, RULE_LABELS, type RuleKey } from "@/lib/listings/options";
import { createClient } from "@/lib/supabase/server";

const CONTRACT_COLUMNS =
  "id, listing_id, interest_id, landlord_id, tenant_id, kind, template_version, terms, status, document_text, document_hash, sent_at, landlord_signed_at, landlord_signature, landlord_signed_name, tenant_signed_at, tenant_signature, tenant_signed_name, signed_at, cancelled_at, cancelled_by, stay_id, created_at, listing:listings!contracts_listing_id_fkey(id, title, city, province), landlord:profiles!contracts_landlord_id_fkey(id, display_name), tenant:profiles!contracts_tenant_id_fkey(id, display_name)";

export async function getContract(id: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("contracts").select(CONTRACT_COLUMNS).eq("id", id).maybeSingle();
  return data;
}
export type ContractRow = NonNullable<Awaited<ReturnType<typeof getContract>>>;

export async function listMyContracts() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("contracts")
    .select("id, kind, status, created_at, sent_at, signed_at, landlord_id, tenant_id, listing:listings!contracts_listing_id_fkey(id, title), landlord:profiles!contracts_landlord_id_fkey(display_name), tenant:profiles!contracts_tenant_id_fkey(display_name)")
    .order("created_at", { ascending: false })
    .limit(100);
  return data ?? [];
}

/** Contrato vivo o firmado de una conversación (para enlazarlo desde el chat). */
export async function getContractForInterest(interestId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("contracts")
    .select("id, status")
    .eq("interest_id", interestId)
    .neq("status", "cancelled")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data;
}

/** Datos de partida del borrador, sacados del anuncio y de su dirección. */
export async function buildDraftFromInterest(interestId: string, landlordId: string) {
  const supabase = await createClient();
  const { data: interest } = await supabase
    .from("interests")
    .select("id, status, from_user, listing:listings!interests_listing_id_fkey(id, owner_id, kind, city, province, rental_term, available_from, available_until, monthly_rent, deposit, bills_included, furnished, rules), guest:profiles!interests_from_user_fkey(display_name)")
    .eq("id", interestId)
    .maybeSingle();
  const listing = interest?.listing;
  if (!interest || !listing || listing.owner_id !== landlordId || interest.status !== "accepted") return null;
  if (listing.kind !== "room" && listing.kind !== "flat") return null;

  const [{ data: address }, { data: me }] = await Promise.all([
    supabase.from("listing_addresses").select("address_line, floor_door, postal_code").eq("listing_id", listing.id).maybeSingle(),
    supabase.from("profiles").select("display_name").eq("id", landlordId).maybeSingle(),
  ]);
  const rules = (listing.rules ?? {}) as Partial<Record<RuleKey, boolean>>;
  const houseRules = RULE_KEYS.filter((k) => rules[k] !== undefined)
    .map((k) => (rules[k] ? RULE_LABELS[k].yes : RULE_LABELS[k].no))
    .join(". ");
  const addressText = [address?.address_line, address?.floor_door, [address?.postal_code, listing.city].filter(Boolean).join(" ")]
    .filter(Boolean)
    .join(", ");

  const kind: ContractKind = suggestedKind(listing.kind, listing.rental_term);
  const terms: Partial<ContractTerms> = {
    landlord_name: me?.display_name ?? "",
    tenant_name: interest.guest?.display_name ?? "",
    address: addressText,
    monthly_rent: listing.monthly_rent ?? 0,
    additional_guarantee: 0,
    payment_day: 5,
    start_date: listing.available_from ?? new Date().toISOString().slice(0, 10),
    end_date: listing.available_until ?? null,
    bills_included: listing.bills_included ?? false,
    furnished: listing.furnished ?? true,
    house_rules: houseRules ? `${houseRules}.` : "",
    seasonal_cause: listing.rental_term === "academic_year" ? "studies" : "",
    seasonal_reason: "",
  };
  return { listing, province: listing.province, interestId: interest.id, tenantId: interest.from_user, kind, terms };
}

/** Condiciones guardadas → valores válidos (o los errores). */
export function parseTerms(raw: unknown) {
  return contractTermsSchema.safeParse(raw);
}

export const ANNEX_BUCKET = "contract-annexes";

/** DNI/NIE, domicilio y email de las partes (RLS: solo las dos partes los leen). */
export async function getContractParties(contractId: string): Promise<Record<PartyRole, PartyDetails | null>> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("contract_parties")
    .select("role, id_number, address, email")
    .eq("contract_id", contractId);
  const pick = (role: PartyRole) => {
    const row = data?.find((r) => r.role === role);
    return row ? { id_number: row.id_number, address: row.address, email: row.email } : null;
  };
  return { landlord: pick("landlord"), tenant: pick("tenant") };
}

/** Documento que acredita la causa del temporal, con un enlace firmado de 1 h para las partes. */
export async function getContractAnnex(contractId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("contract_annexes")
    .select("path, file_name, mime_type, size_bytes, sha256, uploaded_at")
    .eq("contract_id", contractId)
    .maybeSingle();
  if (!data) return null;
  const { data: signed } = await supabase.storage.from(ANNEX_BUCKET).createSignedUrl(data.path, 3600);
  return { ...data, url: signed?.signedUrl ?? null };
}
export type ContractAnnex = NonNullable<Awaited<ReturnType<typeof getContractAnnex>>>;
