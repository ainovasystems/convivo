"use server";

import { createHash, randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth";
import { contractAvailability } from "@/lib/contracts/availability";
import { RECEIPT_EXTENSIONS, RECEIPT_MAX_BYTES, sniffReceiptType } from "@/lib/contracts/deposit-tracking";
import { partyDetailsSchema } from "@/lib/contracts/parties";
import {
  CONTRACT_KINDS,
  contractKindErrors,
  contractTermsSchema,
  isSeasonalKind,
  TEMPLATE_VERSION,
  type ContractKind,
} from "@/lib/contracts/schema";
import { ANNEX_BUCKET, buildDraftFromInterest, getContract, getContractAnnex, getContractParties } from "@/lib/contracts/queries";
import { contractToText, hasPendingGaps, renderContract } from "@/lib/contracts/templates";
import { emailUser } from "@/lib/email/notify";
import { contractSignedEmail, contractToSignEmail } from "@/lib/email/templates";
import { getSiteUrl } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";
import { fieldErrors } from "@/lib/validation/profile";

export type ContractResult = { ok: boolean; message?: string; errors?: Record<string, string> };

const uuid = z.uuid();

/** Crea el borrador desde una conversación con interés aceptado y abre el editor. */
export async function createContractDraft(formData: FormData): Promise<void> {
  const interestId = uuid.safeParse(formData.get("interestId"));
  const user = await getCurrentUser();
  if (!user) redirect("/entrar");
  if (!interestId.success) redirect("/mensajes");

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("contracts")
    .select("id")
    .eq("interest_id", interestId.data)
    .in("status", ["draft", "sent"])
    .maybeSingle();
  if (existing) redirect(`/contratos/${existing.id}`);

  const draft = await buildDraftFromInterest(interestId.data, user.id);
  if (!draft) redirect(`/mensajes/${interestId.data}`);
  // El contrato de habitación solo se ofrece en Galicia (fuera, se confirma la estancia en el chat).
  if (!contractAvailability(draft.listing.kind === "room" ? "room" : "flat", draft.province).available) {
    redirect(`/mensajes/${interestId.data}`);
  }
  const { data, error } = await supabase
    .from("contracts")
    .insert({
      listing_id: draft.listing.id,
      interest_id: draft.interestId,
      landlord_id: user.id,
      tenant_id: draft.tenantId,
      kind: draft.kind,
      template_version: TEMPLATE_VERSION,
      terms: draft.terms,
    })
    .select("id")
    .single();
  if (error || !data) redirect(`/mensajes/${interestId.data}`);
  redirect(`/contratos/${data.id}`);
}

const saveSchema = z.object({ kind: z.enum(CONTRACT_KINDS), terms: z.unknown(), me: z.unknown().optional() });

/** Prefijo de los errores de «tus datos» en el editor del casero (para no chocar con los de las condiciones). */
const ME_PREFIX = "me_";

/** Guarda los datos de quien llama (DNI/NIE, domicilio y email) en un contrato en borrador. */
async function upsertMyDetails(contractId: string, input: unknown): Promise<ContractResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: "Inicia sesión para continuar." };
  const parsed = partyDetailsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error), message: "Revisa tus datos." };
  const contract = await getContract(contractId);
  if (!contract) return { ok: false, message: "Contrato no encontrado." };
  const role = contract.landlord_id === user.id ? "landlord" : contract.tenant_id === user.id ? "tenant" : null;
  if (!role) return { ok: false, message: "Contrato no encontrado." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("contract_parties")
    .upsert({ contract_id: contractId, role, user_id: user.id, ...parsed.data }, { onConflict: "contract_id,role" });
  // Nunca se devuelve ni se registra el dato: solo el mensaje de la BD, que no lo lleva.
  if (error) return { ok: false, message: error.message };
  return { ok: true, message: "Tus datos están guardados." };
}

/** Cada parte guarda sus propios datos para el contrato (solo en borrador: la BD lo impone). */
export async function savePartyDetails(contractId: string, input: unknown): Promise<ContractResult> {
  if (!uuid.safeParse(contractId).success) return { ok: false, message: "Contrato no encontrado." };
  return upsertMyDetails(contractId, input);
}

/** ¿Ha empezado a escribir sus datos? (El email viene relleno con el de la cuenta.) */
const startedDetails = (v: unknown) => {
  if (!v || typeof v !== "object") return false;
  const o = v as Record<string, unknown>;
  return [o.id_number, o.address].some((x) => typeof x === "string" && x.trim() !== "");
};

/** Guarda el borrador (solo el casero, solo en borrador: la BD lo impone) y, si los ha escrito, sus datos. */
export async function saveContractDraft(id: string, input: unknown): Promise<ContractResult> {
  if (!uuid.safeParse(id).success) return { ok: false, message: "Contrato no encontrado." };
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Datos no válidos." };
  const terms = contractTermsSchema.safeParse(parsed.data.terms);
  if (!terms.success) return { ok: false, errors: fieldErrors(terms.error), message: "Revisa los campos marcados." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("contracts")
    .update({ kind: parsed.data.kind, terms: terms.data, template_version: TEMPLATE_VERSION })
    .eq("id", id);
  if (error) return { ok: false, message: error.message };

  if (startedDetails(parsed.data.me)) {
    const me = await upsertMyDetails(id, parsed.data.me);
    if (!me.ok) {
      const errors = Object.fromEntries(Object.entries(me.errors ?? {}).map(([k, v]) => [ME_PREFIX + k, v]));
      return { ok: false, errors, message: me.errors ? "Borrador guardado, pero revisa tus datos." : me.message };
    }
  }
  return { ok: true, message: "Borrador guardado." };
}

/**
 * Sube el documento que acredita la causa del contrato temporal (cualquiera de
 * las partes, solo en borrador). Se guarda en un bucket privado; su huella
 * SHA-256 entra en el texto firmado (Anexo I). Sustituye al anterior.
 */
export async function uploadContractAnnex(contractId: string, formData: FormData): Promise<ContractResult> {
  if (!uuid.safeParse(contractId).success) return { ok: false, message: "Contrato no encontrado." };
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: "Inicia sesión para continuar." };
  const file = formData.get("annex");
  if (!(file instanceof File) || file.size === 0) return { ok: false, errors: { annex: "Elige el documento" }, message: "Elige el documento." };
  if (file.size > RECEIPT_MAX_BYTES) return { ok: false, errors: { annex: "El documento pesa demasiado (máximo 2,5 MB)" }, message: "Revisa el documento." };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const ext = sniffReceiptType(bytes);
  if (!ext) return { ok: false, errors: { annex: "Sube un PDF o una imagen (JPG, PNG o WebP)" }, message: "Revisa el documento." };

  const supabase = await createClient();
  const previous = await getContractAnnex(contractId);
  const path = `${contractId}/${randomUUID()}.${ext}`;
  const { error: upError } = await supabase.storage.from(ANNEX_BUCKET).upload(path, bytes, { contentType: RECEIPT_EXTENSIONS[ext] });
  if (upError) return { ok: false, message: "No se pudo subir el documento. Comprueba que el contrato sigue en borrador e inténtalo de nuevo." };

  const row = {
    contract_id: contractId,
    path,
    // Nombre genérico: el del fichero original puede llevar datos personales.
    file_name: `documento-causa.${ext}`,
    mime_type: RECEIPT_EXTENSIONS[ext],
    size_bytes: bytes.byteLength,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    uploaded_by: user.id,
  };
  const { error } = await supabase.from("contract_annexes").upsert(row, { onConflict: "contract_id" });
  if (error) {
    await supabase.storage.from(ANNEX_BUCKET).remove([path]);
    return { ok: false, message: error.message };
  }
  if (previous && previous.path !== path) await supabase.storage.from(ANNEX_BUCKET).remove([previous.path]);
  return { ok: true, message: "Documento adjuntado." };
}

/** Envía a firmar: genera el texto definitivo en el servidor y lo sella en la BD. */
export async function sendContract(id: string, input: unknown): Promise<ContractResult> {
  const saved = await saveContractDraft(id, input);
  if (!saved.ok) return saved;
  const user = await getCurrentUser();
  const contract = await getContract(id);
  if (!user || !contract || contract.landlord_id !== user.id) return { ok: false, message: "Contrato no encontrado." };

  const kind = contract.kind as ContractKind;
  const terms = contractTermsSchema.parse(contract.terms);
  const kindErrors = contractKindErrors(kind, terms);
  if (Object.keys(kindErrors).length) return { ok: false, errors: kindErrors, message: "Faltan datos para este tipo de contrato." };

  const [parties, annex] = await Promise.all([getContractParties(id), getContractAnnex(id)]);
  if (!parties.landlord) return { ok: false, message: "Completa tus datos (DNI/NIE, domicilio y email) antes de enviarlo." };
  if (!parties.tenant) {
    return { ok: false, message: `Falta que ${contract.tenant?.display_name ?? "la otra parte"} complete sus datos (DNI/NIE, domicilio y email) en este contrato.` };
  }
  if (isSeasonalKind(kind) && !annex) {
    return { ok: false, errors: { annex: "Adjunta el documento que acredita la causa" }, message: "Falta el documento que acredita la causa." };
  }

  const text = contractToText(
    renderContract(kind, terms, {
      city: contract.listing?.city ?? null,
      contractId: contract.id,
      landlordId: contract.landlord_id,
      tenantId: contract.tenant_id,
      landlord: parties.landlord,
      tenant: parties.tenant,
      annex: isSeasonalKind(kind) && annex ? { file_name: annex.file_name, sha256: annex.sha256 } : null,
    }),
  );
  if (hasPendingGaps(text)) return { ok: false, message: "Faltan datos en el contrato: revisa la vista previa." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("send_contract", { p_contract_id: id, p_document_text: text });
  if (error) return { ok: false, message: error.message };

  const url = `${await getSiteUrl()}/contratos/${id}`;
  await emailUser(contract.tenant_id, () =>
    contractToSignEmail({
      name: contract.tenant?.display_name ?? "",
      landlordName: contract.landlord?.display_name ?? "",
      listingTitle: contract.listing?.title ?? "el anuncio",
      url,
    }),
  );
  revalidatePath(`/contratos/${id}`);
  return { ok: true, message: "Contrato enviado para firmar." };
}

const signSchema = z.object({
  fullName: z.string().trim().min(5, { error: "Escribe tu nombre completo" }).max(120),
  hash: z.string().regex(/^[0-9a-f]{64}$/),
  accept: z.literal(true, { error: "Tienes que confirmar que has leído y aceptas el contrato" }),
});

export async function signContract(id: string, input: unknown): Promise<ContractResult> {
  if (!uuid.safeParse(id).success) return { ok: false, message: "Contrato no encontrado." };
  const parsed = signSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error), message: parsed.error.issues[0]?.message };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("sign_contract", {
    p_contract_id: id,
    p_full_name: parsed.data.fullName,
    p_document_hash: parsed.data.hash,
  });
  if (error) return { ok: false, message: error.message };

  if (data?.status === "signed") {
    const contract = await getContract(id);
    const url = `${await getSiteUrl()}/contratos/${id}`;
    for (const party of [
      { id: data.landlord_id, name: contract?.landlord?.display_name },
      { id: data.tenant_id, name: contract?.tenant?.display_name },
    ]) {
      await emailUser(party.id, () =>
        contractSignedEmail({ name: party.name ?? "", listingTitle: contract?.listing?.title ?? "el anuncio", url }),
      );
    }
  }
  // Si falta la otra parte, la pantalla ya lo dice («Ya has firmado…»): sin una segunda frase casi igual (menor 21).
  return data?.status === "signed" ? { ok: true, message: "Contrato firmado por las dos partes." } : { ok: true };
}

export async function cancelContract(id: string): Promise<ContractResult> {
  if (!uuid.safeParse(id).success) return { ok: false, message: "Contrato no encontrado." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_contract", { p_contract_id: id });
  if (error) return { ok: false, message: error.message };
  return { ok: true, message: "Contrato cancelado." };
}
