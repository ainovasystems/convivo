import "server-only";

import { cache } from "react";

import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type Suspension = { reason: string; suspended_at: string };

/** La suspensión vigente de quien ha entrado (o null). Cacheada por petición. */
export const getMySuspension = cache(async (): Promise<Suspension | null> => {
  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("account_suspensions")
    .select("reason, suspended_at")
    .eq("user_id", user.id)
    .is("lifted_at", null)
    .maybeSingle();
  return data;
});

export async function isAccountSuspended(userId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("is_account_suspended", { p_user_id: userId });
  return data === true;
}

/** Admite el enlace a un perfil (o el propio identificador) pegado por un admin. */
export function profileIdFromInput(input: string): string | null {
  const match = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.exec(input);
  return match ? match[0].toLowerCase() : null;
}
