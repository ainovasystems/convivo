"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth";
import { LISTING_KINDS, type ListingKind, type ListingStatus } from "@/lib/listings/options";
import { ENERGY_RATINGS } from "@/lib/contracts/schema";
import { legalInfoErrors } from "@/lib/listings/legal-info";
import { listingRuleIssues } from "@/lib/listings/rdl";
import {
  type ListingDraft,
  listingDraftSchema,
  photoPathBelongsTo,
  photosSchema,
  listingTextErrors,
  publishErrors,
  salvageDraft,
  toListingRow,
} from "@/lib/listings/schema";
import { runSearchAlertEmails } from "@/lib/searches/notify";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors } from "@/lib/validation/profile";

export type SaveResult = { ok: boolean; message?: string; errors?: Record<string, string>; savedAt?: string };

const idSchema = z.uuid();

async function requireOwnListing(id: string) {
  const user = await getCurrentUser();
  if (!user || !idSchema.safeParse(id).success) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("listings")
    .select("id, kind, status, photos, owner_id")
    .eq("id", id)
    .eq("owner_id", user.id)
    .maybeSingle();
  return data ? { user, supabase, listing: data } : null;
}

const NOT_FOUND: SaveResult = { ok: false, message: "No encontramos ese anuncio o tu sesión ha caducado." };

/** Paso "tipo": crea el borrador y lleva al asistente. */
export async function createDraft(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/entrar?next=/publicar");
  const kind = z.enum(LISTING_KINDS).safeParse(formData.get("kind"));
  if (!kind.success) redirect("/publicar");

  const supabase = await createClient();
  // Doble envío (doble clic sin JavaScript, reintento de la red): si hace un
  // momento se creó un borrador vacío del mismo tipo, se sigue con ese (menor 8).
  const { data: recent } = await supabase
    .from("listings")
    .select("id")
    .eq("owner_id", user.id)
    .eq("kind", kind.data)
    .eq("status", "draft")
    .eq("title", "")
    .gte("created_at", new Date(Date.now() - 15_000).toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (recent) redirect(`/publicar/${recent.id}?paso=datos`);

  const { data, error } = await supabase
    .from("listings")
    .insert({ owner_id: user.id, kind: kind.data })
    .select("id")
    .single();
  if (error || !data) redirect("/publicar?error=1");
  redirect(`/publicar/${data.id}?paso=datos`);
}

async function persist(
  ctx: NonNullable<Awaited<ReturnType<typeof requireOwnListing>>>,
  draft: ListingDraft,
  status?: ListingStatus,
): Promise<SaveResult> {
  const { supabase, listing } = ctx;
  const row = toListingRow(listing.kind as ListingKind, draft);
  const { error } = await supabase
    .from("listings")
    .update(status ? { ...row, status } : row)
    .eq("id", listing.id);
  if (error) {
    return { ok: false, message: "No hemos podido guardar el anuncio. Revisa los datos e inténtalo de nuevo." };
  }

  const a = draft.address;
  if (listing.kind !== "seeking" && a.addressLine) {
    const { error: addrError } = await supabase.from("listing_addresses").upsert({
      listing_id: listing.id,
      address_line: a.addressLine,
      floor_door: a.floorDoor || null,
      postal_code: a.postalCode || null,
    });
    if (addrError) return { ok: false, errors: { "address.addressLine": "Dirección no válida" } };
  } else {
    await supabase.from("listing_addresses").delete().eq("listing_id", listing.id);
  }
  return { ok: true, savedAt: new Date().toISOString() };
}

/**
 * Guarda el anuncio. En borrador admite datos incompletos (autoguardado);
 * si ya está publicado/pausado exige lo mismo que para publicar.
 */
export async function saveListing(id: string, input: unknown): Promise<SaveResult> {
  const ctx = await requireOwnListing(id);
  if (!ctx) return NOT_FOUND;
  if (ctx.listing.status === "closed") return { ok: false, message: "Un anuncio cerrado no se puede editar." };

  const isDraft = ctx.listing.status === "draft";
  // En borrador, un campo no válido (un número fuera de rango…) no impide guardar
  // lo demás: se aparta ese campo, se guarda el resto y se dice cuál está mal.
  // Un anuncio ya publicado no se guarda a medias: exige todos los datos bien.
  const strict = listingDraftSchema.safeParse(input);
  const salvaged = strict.success ? { data: strict.data, dropped: {} } : isDraft ? salvageDraft(input) : null;
  if (!salvaged) {
    return { ok: false, errors: strict.success ? {} : fieldErrors(strict.error), message: "Revisa los campos marcados." };
  }

  // Datos personales: no se guarda ni en borrador (el borrador ya es texto del anuncio).
  const personal = listingTextErrors(salvaged.data);
  if (Object.keys(personal).length) return { ok: false, errors: { ...salvaged.dropped, ...personal }, message: "Quita los datos personales marcados." };

  if (!isDraft) {
    const errors = publishErrors(ctx.listing.kind as ListingKind, salvaged.data);
    if (Object.keys(errors).length) return { ok: false, errors, message: "Faltan datos obligatorios." };
  }

  const result = await persist(ctx, salvaged.data);
  if (result.ok) {
    revalidatePath(`/anuncios/${id}`);
    revalidatePath("/mis-anuncios");
  }
  const skipped = Object.keys(salvaged.dropped).length;
  if (result.ok && skipped > 0) {
    return {
      ...result,
      errors: salvaged.dropped,
      message: `Guardado, salvo ${skipped === 1 ? "el campo marcado" : `los ${skipped} campos marcados`}: corrígelo${skipped === 1 ? "" : "s"} para que también se guarde${skipped === 1 ? "" : "n"}.`,
    };
  }
  return result;
}

export async function publishListing(id: string, input: unknown): Promise<SaveResult> {
  const ctx = await requireOwnListing(id);
  if (!ctx) return NOT_FOUND;
  if (ctx.listing.status !== "draft") return { ok: false, message: "Este anuncio ya estaba publicado." };

  const parsed = listingDraftSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error), message: "Revisa los campos marcados." };
  const errors = publishErrors(ctx.listing.kind as ListingKind, parsed.data, { newListing: true });
  if (Object.keys(errors).length) return { ok: false, errors, message: "Faltan datos para publicar." };

  const result = await persist(ctx, parsed.data, "active");
  if (!result.ok) return result;
  await runSearchAlertEmails();

  revalidatePath("/anuncios");
  revalidatePath("/mis-anuncios");
  redirect(`/anuncios/${id}?publicado=1`);
}

/** Guarda la lista ordenada de fotos y borra del Storage las que se quitaron. */
export async function updatePhotos(id: string, paths: unknown): Promise<SaveResult> {
  const ctx = await requireOwnListing(id);
  if (!ctx) return NOT_FOUND;
  const parsed = photosSchema.safeParse(paths);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message };
  if (!parsed.data.every((p) => photoPathBelongsTo(p, ctx.user.id, id))) {
    return { ok: false, message: "Alguna foto no pertenece a este anuncio." };
  }
  if (new Set(parsed.data).size !== parsed.data.length) return { ok: false, message: "Fotos duplicadas." };

  const { error } = await ctx.supabase.from("listings").update({ photos: parsed.data }).eq("id", id);
  if (error) return { ok: false, message: "No hemos podido guardar las fotos." };

  const removed = ctx.listing.photos.filter((p) => !parsed.data.includes(p));
  if (removed.length) await ctx.supabase.storage.from("listing-photos").remove(removed);

  revalidatePath(`/anuncios/${id}`);
  return { ok: true, savedAt: new Date().toISOString() };
}

const TRANSITIONS: Record<ListingStatus, ListingStatus[]> = {
  draft: [],
  active: ["paused", "closed"],
  paused: ["active", "closed"],
  closed: [],
};

export async function setListingStatus(id: string, status: ListingStatus): Promise<SaveResult> {
  const ctx = await requireOwnListing(id);
  if (!ctx) return NOT_FOUND;
  if (!TRANSITIONS[ctx.listing.status as ListingStatus].includes(status)) {
    return { ok: false, message: "Ese cambio de estado no está permitido." };
  }
  if (status === "active") {
    // RDL 29/2026: un anuncio que no cumple las normas no se reactiva; se explica qué corregir.
    const { data: row } = await ctx.supabase
      .from("listings")
      .select("kind, rental_type, rental_term, available_from, move_in_date, available_until, min_stay_days, publisher_type, publisher_role, sublet_consent_at, seasonal_cause, city, energy_consumption, energy_emissions, reference_index, rent_limit")
      .eq("id", id)
      .single();
    const legal =
      row && row.kind !== "seeking"
        ? Object.values(
            legalInfoErrors({
              city: row.city,
              energyConsumption: ENERGY_RATINGS.find((r) => r === row.energy_consumption) ?? null,
              energyEmissions: ENERGY_RATINGS.find((r) => r === row.energy_emissions) ?? null,
              referenceIndex: row.reference_index,
              rentLimit: row.rent_limit,
            }),
          )
        : [];
    const issues = row ? [...listingRuleIssues(row), ...legal] : [];
    if (issues.length) return { ok: false, message: `Antes de reactivarlo, edítalo: ${issues.join(" ")}` };
  }
  const { error } = await ctx.supabase.from("listings").update({ status }).eq("id", id);
  if (error) return { ok: false, message: "No hemos podido cambiar el estado." };
  if (status === "active") await runSearchAlertEmails();
  revalidatePath("/mis-anuncios");
  revalidatePath("/anuncios");
  revalidatePath(`/anuncios/${id}`);
  return { ok: true };
}

/**
 * Archivar un anuncio cerrado: solo lo quita de «Mis anuncios». El anuncio no
 * cambia (sigue cerrado) y sus contratos, estancias y reseñas no se tocan.
 * La BD solo deja archivar anuncios propios y cerrados (RLS de listing_archives).
 */
export async function archiveListing(id: string): Promise<SaveResult> {
  const ctx = await requireOwnListing(id);
  if (!ctx) return NOT_FOUND;
  if (ctx.listing.status !== "closed") return { ok: false, message: "Solo se pueden archivar anuncios cerrados." };
  const { error } = await ctx.supabase.from("listing_archives").upsert(
    { listing_id: id, owner_id: ctx.user.id },
    { onConflict: "listing_id", ignoreDuplicates: true },
  );
  if (error) return { ok: false, message: "No hemos podido archivar el anuncio." };
  revalidatePath("/mis-anuncios");
  return { ok: true };
}

/** Devolver a la lista un anuncio archivado. */
export async function unarchiveListing(id: string): Promise<SaveResult> {
  const ctx = await requireOwnListing(id);
  if (!ctx) return NOT_FOUND;
  const { error } = await ctx.supabase.from("listing_archives").delete().eq("listing_id", id);
  if (error) return { ok: false, message: "No hemos podido devolverlo a la lista." };
  revalidatePath("/mis-anuncios");
  return { ok: true };
}

export async function deleteDraft(id: string): Promise<SaveResult> {
  const ctx = await requireOwnListing(id);
  if (!ctx) return NOT_FOUND;
  if (ctx.listing.status !== "draft") return { ok: false, message: "Solo se pueden borrar borradores." };
  const { error } = await ctx.supabase.from("listings").delete().eq("id", id);
  if (error) return { ok: false, message: "No hemos podido borrar el borrador." };
  if (ctx.listing.photos.length) await ctx.supabase.storage.from("listing-photos").remove(ctx.listing.photos);
  revalidatePath("/mis-anuncios");
  return { ok: true };
}

/** Duplica un anuncio como borrador nuevo (con copia de fotos y dirección). */
export async function duplicateListing(id: string): Promise<SaveResult> {
  const ctx = await requireOwnListing(id);
  if (!ctx) return NOT_FOUND;
  const { supabase, user } = ctx;

  const { data: src } = await supabase.from("listings").select("*").eq("id", id).single();
  if (!src) return NOT_FOUND;
  // La casilla del realquiler no se copia: quien publica la vuelve a marcar (se guarda cuándo).
  const {
    id: _id, status: _s, created_at: _c, updated_at: _u, published_at: _p, photos: _ph, sublet_consent_at: _sc, ...rest
  } = src;
  void [_id, _s, _c, _u, _p, _ph, _sc];

  const { data: copy, error } = await supabase
    .from("listings")
    .insert({ ...rest, owner_id: user.id, status: "draft", title: `${src.title} (copia)`.slice(0, 120) })
    .select("id")
    .single();
  if (error || !copy) return { ok: false, message: "No hemos podido duplicar el anuncio." };

  const newPhotos: string[] = [];
  for (const path of src.photos) {
    const target = `${user.id}/${copy.id}/${path.split("/").pop()}`;
    const { error: copyError } = await supabase.storage.from("listing-photos").copy(path, target);
    if (!copyError) newPhotos.push(target);
  }
  if (newPhotos.length) await supabase.from("listings").update({ photos: newPhotos }).eq("id", copy.id);

  const { data: addr } = await supabase.from("listing_addresses").select("*").eq("listing_id", id).maybeSingle();
  if (addr) {
    await supabase.from("listing_addresses").insert({
      listing_id: copy.id,
      address_line: addr.address_line,
      floor_door: addr.floor_door,
      postal_code: addr.postal_code,
    });
  }

  revalidatePath("/mis-anuncios");
  redirect(`/publicar/${copy.id}?paso=datos`);
}
