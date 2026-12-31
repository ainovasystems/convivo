"use server";

import { z } from "zod";

import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type MoveOutResult = { ok: boolean; message?: string };

const id = z.uuid();
const draft = z.object({
  keys_on: z.iso.date({ error: "Pon la fecha de entrega de las llaves" }),
  state: z.string().trim().min(20, { error: "Describe el estado de la vivienda (20 caracteres como mínimo)" }).max(3000),
});

export async function saveMoveOut(contractId: string, input: { keys_on: string; state: string }): Promise<MoveOutResult> {
  if (!id.safeParse(contractId).success) return { ok: false, message: "Contrato no encontrado." };
  if (!(await getCurrentUser())) return { ok: false, message: "Inicia sesión para continuar." };
  const parsed = draft.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_move_out", { p_contract_id: contractId, p_keys_on: parsed.data.keys_on, p_state: parsed.data.state });
  if (error) return { ok: false, message: error.message };
  return { ok: true, message: "Acta guardada. Ahora podéis firmarla." };
}

export async function signMoveOut(contractId: string, input: { fullName: string; hash: string }): Promise<MoveOutResult> {
  if (!id.safeParse(contractId).success) return { ok: false, message: "Contrato no encontrado." };
  if (!(await getCurrentUser())) return { ok: false, message: "Inicia sesión para continuar." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("sign_move_out", {
    p_contract_id: contractId,
    p_full_name: input.fullName.slice(0, 200),
    p_document_hash: input.hash.slice(0, 100),
  });
  if (error) return { ok: false, message: error.message };
  return { ok: true };
}
