"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { createClient } from "@/lib/supabase/server";

// Las dos funciones de la base de datos comprueban que quien llama es admin.
export async function setCharging(formData: FormData): Promise<void> {
  const code = z.string().regex(/^ES-[A-Z]{2}$/).parse(formData.get("code"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_charging", { p_code: code, p_active: formData.get("active") === "1" });
  if (error) throw error;
  revalidatePath("/admin");
}

export async function resolveFee(formData: FormData): Promise<void> {
  const contractId = z.uuid().parse(formData.get("contractId"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_resolve_fee", { p_contract_id: contractId, p_charge: formData.get("charge") === "1" });
  if (error) throw error;
  revalidatePath("/admin");
}
