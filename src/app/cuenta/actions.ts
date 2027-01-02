"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth";
import { forgetDeletedPayments } from "@/lib/billing/forget";
import type { FormState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

const deleteSchema = z.object({
  confirm: z.literal("BORRAR", { error: "Escribe BORRAR en mayúsculas para confirmar" }),
});

/** Todas las rutas de un usuario en un bucket (carpeta {uid}/ y una subcarpeta). */
async function listOwnFiles(supabase: Awaited<ReturnType<typeof createClient>>, bucket: string, uid: string) {
  const paths: string[] = [];
  const { data: top } = await supabase.storage.from(bucket).list(uid, { limit: 1000 });
  for (const item of top ?? []) {
    if (item.id) {
      paths.push(`${uid}/${item.name}`);
    } else {
      // Sin id es una carpeta (p. ej. el id del anuncio).
      const { data: inner } = await supabase.storage.from(bucket).list(`${uid}/${item.name}`, { limit: 1000 });
      for (const f of inner ?? []) if (f.id) paths.push(`${uid}/${item.name}/${f.name}`);
    }
  }
  return paths;
}

/**
 * Borra la cuenta. Primero las fotos y el avatar de Storage (con la sesión de
 * la propia persona: RLS solo le deja tocar su carpeta) y después
 * delete_my_account, que borra el usuario y desvincula el perfil en la BD («Usuario eliminado»).
 */
export async function deleteAccount(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = deleteSchema.safeParse({ confirm: formData.get("confirm") });
  if (!parsed.success) return { status: "error", errors: { confirm: "Escribe BORRAR en mayúsculas para confirmar" } };

  const user = await getCurrentUser();
  if (!user) redirect("/entrar?next=/cuenta");
  const supabase = await createClient();

  for (const bucket of ["avatars", "listing-photos"]) {
    const paths = await listOwnFiles(supabase, bucket, user.id);
    if (paths.length) {
      const { error } = await supabase.storage.from(bucket).remove(paths);
      if (error) return { status: "error", message: "No hemos podido borrar tus fotos. Inténtalo de nuevo." };
    }
  }

  const { error } = await supabase.rpc("delete_my_account", { p_confirm: parsed.data.confirm });
  if (error) return { status: "error", message: "No hemos podido borrar la cuenta. Inténtalo de nuevo." };

  // Con la cuenta ya borrada; si el proveedor falla, lo repite la tarea diaria.
  try {
    await forgetDeletedPayments(user.id);
  } catch (e) {
    console.error("[cobros] datos de pago pendientes de borrar", e instanceof Error ? e.message : e);
  }

  await supabase.auth.signOut();
  redirect("/?cuenta=borrada");
}

/** Deshace un bloqueo propio. RLS solo deja borrar los bloqueos de quien llama. */
export async function unblockUser(blockedId: string): Promise<FormState> {
  const user = await getCurrentUser();
  if (!user) return { status: "error", message: "Tu sesión ha caducado. Vuelve a entrar." };
  if (!z.uuid().safeParse(blockedId).success) return { status: "error", message: "Persona no válida." };

  const supabase = await createClient();
  const { error } = await supabase.from("blocks").delete().eq("blocker_id", user.id).eq("blocked_id", blockedId);
  if (error) return { status: "error", message: "No se ha podido desbloquear. Inténtalo de nuevo." };
  revalidatePath("/cuenta");
  revalidatePath("/mensajes");
  return { status: "success" };
}
