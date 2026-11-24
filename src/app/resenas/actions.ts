"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { emailUser } from "@/lib/email/notify";
import { reviewHiddenEmail } from "@/lib/email/templates";
import type { FormState } from "@/lib/forms";
import {
  reportReviewSchema,
  responseSchema,
  reviewFormDataToObject,
  reviewSchema,
  WITHDRAWAL_PENDING_MESSAGE,
  WITHDRAWAL_REASON,
  WITHDRAWAL_SENT_MESSAGE,
  withdrawalRequestSchema,
} from "@/lib/reviews/schema";
import { recordSignal } from "@/lib/signals";
import { getSiteUrl } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors } from "@/lib/validation/profile";
import type { Database } from "@/types/database.types";

const SESSION_EXPIRED: FormState = { status: "error", message: "Tu sesión ha caducado. Vuelve a entrar." };

function dbErrorMessage(error: { message: string; code?: string }) {
  if (error.message.includes("reviews_unique")) return "Ya has reseñado a esta persona o inmueble en esta estancia.";
  if (error.message.includes("review_responses_pkey")) return "Ya respondiste a esta reseña. La respuesta no se puede cambiar.";
  if (error.message.includes("reports_one_open_per_review")) return "Ya denunciaste esta reseña. La estamos revisando.";
  if (error.code === "42501" || error.message.includes("row-level security")) return "No tienes permiso para hacer esto.";
  return /^[A-ZÁÉÍÓÚ¿¡]/.test(error.message) ? error.message : "No se ha podido completar la acción.";
}

export async function createReview(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return SESSION_EXPIRED;
  const parsed = reviewSchema.safeParse(reviewFormDataToObject(formData));
  if (!parsed.success) return { status: "error", message: "Revisa los campos marcados.", errors: fieldErrors(parsed.error) };
  const r = parsed.data;

  const supabase = await createClient();
  // `relationship` y `published_at` son NOT NULL pero los calcula el trigger
  // private.reviews_before_insert; el cliente ni siquiera tiene permiso para
  // enviarlos. Por eso el tipo generado los pide y aquí se omiten a propósito.
  const row = {
    stay_id: r.stayId,
    author_id: user.id,
    subject_type: r.subjectType,
    subject_listing_id: r.subjectType === "listing" ? r.subjectId : null,
    subject_user_id: r.subjectType === "user" ? r.subjectId : null,
    rating: r.rating,
    criteria: r.criteria,
    body: r.body,
  } as unknown as Database["public"]["Tables"]["reviews"]["Insert"];
  const { data, error } = await supabase
    .from("reviews")
    .insert(row)
    .select("id")
    .single();
  if (error || !data) return { status: "error", message: dbErrorMessage(error ?? { message: "" }) };

  await recordSignal();
  revalidatePath("/mis-resenas");
  if (r.subjectType === "user") revalidatePath(`/perfil/${r.subjectId}`);
  else revalidatePath(`/anuncios/${r.subjectId}`);
  redirect(`/mis-resenas?enviada=${data.id}`);
}

export async function respondToReview(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return SESSION_EXPIRED;
  const parsed = responseSchema.safeParse({ reviewId: formData.get("reviewId"), body: formData.get("body") });
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase
    .from("review_responses")
    .insert({ review_id: parsed.data.reviewId, author_id: user.id, body: parsed.data.body });
  if (error) return { status: "error", message: dbErrorMessage(error) };
  // Sin revalidatePath: el cliente hace router.refresh() al recibir el éxito.
  // Revalidar aquí desmontaba el propio formulario mientras llegaba la
  // respuesta y, a veces, la acción se quedaba "pendiente" para siempre.
  return { status: "success", message: "Respuesta publicada." };
}

export async function reportReview(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return SESSION_EXPIRED;
  const parsed = reportReviewSchema.safeParse({
    reviewId: formData.get("reviewId"),
    reason: formData.get("reason"),
    details: formData.get("details") || undefined,
  });
  if (!parsed.success) return { status: "error", errors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  // Antes de denunciar: si la denuncia la oculta, quien denuncia ya no podrá leerla.
  // Si ahora no se ve es que ya estaba oculta (y su autor, avisado).
  const { data: review } =
    parsed.data.reason === "personal_data"
      ? await supabase
          .from("reviews")
          .select("author_id, deleted_at, author:profiles!reviews_author_id_fkey(display_name), subject_user:profiles!reviews_subject_user_id_fkey(display_name), subject_listing:listings!reviews_subject_listing_id_fkey(title)")
          .eq("id", parsed.data.reviewId)
          .maybeSingle()
      : { data: null };

  const { error } = await supabase.from("reports").insert({
    reporter_id: user.id,
    target_review_id: parsed.data.reviewId,
    reason: parsed.data.reason,
    details: parsed.data.details ?? null,
  });
  if (error) return { status: "error", message: dbErrorMessage(error) };

  // Ocultación cautelar (auditoría 4B, duda 5): el aviso de la app lo pone la base
  // de datos; aquí va el email al autor, con el motivo y la vía para responder.
  if (review && !review.deleted_at && review.author_id !== user.id) {
    const site = await getSiteUrl();
    await emailUser(review.author_id, () =>
      reviewHiddenEmail({
        name: review.author?.display_name ?? "",
        subjectName: review.subject_user?.display_name ?? review.subject_listing?.title ?? "otra persona",
        url: `${site}/mis-resenas`,
        termsUrl: `${site}/terminos`,
      }),
    );
  }

  // No revalidamos la página: si la denuncia oculta la reseña, la tarjeta
  // desaparecería y la persona no vería la confirmación. Se oculta en la
  // siguiente carga (y para el resto de visitantes, ya mismo: lo decide RLS).
  return {
    status: "success",
    message:
      parsed.data.reason === "personal_data"
        ? "Gracias. La reseña queda oculta hasta que la revisemos."
        : "Gracias. Revisaremos la reseña; mientras tanto sigue visible.",
  };
}

/**
 * Solicitar la retirada de una reseña propia (auditoría I11). No la borra: crea
 * una denuncia con el motivo `author_withdrawal`, que decide un admin. La base
 * de datos comprueba que la reseña sea de quien lo pide y que haya motivo.
 */
export async function requestReviewWithdrawal(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return SESSION_EXPIRED;
  const parsed = withdrawalRequestSchema.safeParse({ reviewId: formData.get("reviewId"), reason: formData.get("reason") });
  if (!parsed.success) {
    return { status: "error", errors: fieldErrors(parsed.error), values: { reason: String(formData.get("reason") ?? "").slice(0, 1000) } };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("reports").insert({
    reporter_id: user.id,
    target_review_id: parsed.data.reviewId,
    reason: WITHDRAWAL_REASON,
    details: parsed.data.reason,
  });
  if (error) {
    const message = error.message.includes("reports_one_open_per_review") ? WITHDRAWAL_PENDING_MESSAGE : dbErrorMessage(error);
    return { status: "error", message, values: { reason: parsed.data.reason } };
  }
  // Sin revalidatePath: el cliente muestra ya la confirmación y hace router.refresh().
  return { status: "success", message: WITHDRAWAL_SENT_MESSAGE };
}
