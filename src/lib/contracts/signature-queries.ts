import { createClient } from "@/lib/supabase/server";

/** Si hace falta código para firmar y qué constancia hay de las firmas (RLS: solo las partes). */
export async function getSignatureInfo(contractId: string) {
  const supabase = await createClient();
  const [required, evidence, stamp] = await Promise.all([
    supabase.rpc("signature_code_required"),
    supabase.from("signature_evidence").select("role, email, code_verified_at").eq("contract_id", contractId),
    supabase.from("contract_timestamps").select("created_at").eq("contract_id", contractId).maybeSingle(),
  ]);
  return { needsCode: required.data === true, evidence: evidence.data ?? [], stamp: stamp.data };
}
