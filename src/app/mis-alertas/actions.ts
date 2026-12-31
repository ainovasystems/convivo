"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth";
import { searchToSave } from "@/lib/searches/filters";
import { createClient } from "@/lib/supabase/server";

const uuid = z.uuid();

export async function saveSearch(formData: FormData): Promise<void> {
  const query = z.string().max(600).catch("").parse(formData.get("query"));
  const user = await getCurrentUser();
  if (!user) redirect(`/entrar?next=${encodeURIComponent(`/anuncios?${query}`)}`);
  const filters = searchToSave(Object.fromEntries(new URLSearchParams(query)));
  const supabase = await createClient();
  const { error } = await supabase.from("saved_searches").insert({ user_id: user.id, filters });
  // 23505: ya la tenía guardada.
  if (error && error.code !== "23505") redirect(`/mis-alertas?error=${error.code === "23514" ? "limite" : "guardar"}`);
  redirect("/mis-alertas?guardada=1");
}

export async function setSearchEmail(formData: FormData): Promise<void> {
  const id = uuid.safeParse(formData.get("id"));
  if (!id.success) return;
  const supabase = await createClient();
  await supabase.from("saved_searches").update({ email: formData.get("email") === "1" }).eq("id", id.data);
  revalidatePath("/mis-alertas");
}

export async function deleteSearch(formData: FormData): Promise<void> {
  const id = uuid.safeParse(formData.get("id"));
  if (!id.success) return;
  const supabase = await createClient();
  await supabase.from("saved_searches").delete().eq("id", id.data);
  revalidatePath("/mis-alertas");
}
