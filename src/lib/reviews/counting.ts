import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database.types";

export const COUNTS_LABEL = "Estancia con contrato en Hommie";
export const NOT_COUNTED_LABEL = "No cuenta para la media";
export const NOT_COUNTED_HINT =
  "Solo puntúan las reseñas de estancias con contrato firmado en Hommie y registradas a tiempo.";

/** Marca cada reseña publicada con si cuenta para la media (lo decide la base de datos). */
export async function markCounting<T extends { id: string }>(
  supabase: SupabaseClient<Database>,
  reviews: T[],
): Promise<Array<T & { counts: boolean }>> {
  if (reviews.length === 0) return [];
  const { data, error } = await supabase.rpc("reviews_that_count", { p_review_ids: reviews.map((r) => r.id) });
  if (error) throw error;
  const counting = new Set(data ?? []);
  return reviews.map((r) => ({ ...r, counts: counting.has(r.id) }));
}
