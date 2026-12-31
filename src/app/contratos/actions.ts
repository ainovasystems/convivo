"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { randomInt } from "node:crypto";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth";
import { CONSENT_VERSION } from "@/lib/billing/consent";
import { formatPrice, getContractFee } from "@/lib/billing/queries";
import { contractAvailability } from "@/lib/contracts/availability";
import { partyDetailsSchema } from "@/lib/contracts/parties";
import {
  CONTRACT_KINDS,
  contractKindErrors,
  contractTermsSchema,
  CAUSE_PROOF_MESSAGE,
  isSeasonalKind,
  TEMPLATE_VERSION,
  type ContractKind,
} from "@/lib/contracts/schema";
import { isTensionedZone } from "@/lib/listings/tensioned-zones";
import { buildDraftFromInterest, getContract, getCoTenants, getContractParties } from "@/lib/contracts/queries";
import { contractToText, hasPendingGaps, renderContract } from "@/lib/contracts/templates";
import { requestTimestamp, signedContractHash } from "@/lib/contracts/timestamp";
import { getMailer } from "@/lib/email/mailer";
import { emailUser } from "@/lib/email/notify";
import { contractSignedEmail, contractToSignEmail, feeConfirmationEmail, signatureCodeEmail } from "@/lib/email/templates";
import { getClientIp, getSignalSecret, hashSignal } from "@/lib/signals";
import { getSiteUrl } from "@/lib/site-url";
import { createAdminClient } from "@/lib/supabase/admin";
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
/** Casilla del temporal al enviar: «He recibido y comprobado el justificante de la causa». No se guarda en el borrador. */
const causeProofSchema = z.object({ causeProofChecked: z.boolean().catch(false).default(false) }).catch({ causeProofChecked: false });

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
 * Envía a firmar: genera el texto definitivo en el servidor y lo sella en la BD.
 * En un temporal, el casero tiene que marcar que ha recibido y comprobado el
 * justificante de la causa (Hommie no lo recibe ni lo guarda).
 */
export async function sendContract(id: string, input: unknown): Promise<ContractResult> {
  const saved = await saveContractDraft(id, input);
  if (!saved.ok) return saved;
  const user = await getCurrentUser();
  const contract = await getContract(id);
  if (!user || !contract || contract.landlord_id !== user.id) return { ok: false, message: "Contrato no encontrado." };

  const kind = contract.kind as ContractKind;
  const terms = contractTermsSchema.parse(contract.terms);
  const kindErrors = contractKindErrors(kind, terms, isTensionedZone(contract.listing?.city));
  if (Object.keys(kindErrors).length) return { ok: false, errors: kindErrors, message: "Faltan datos para este tipo de contrato." };

  const parties = await getContractParties(id);
  if (!parties.landlord) return { ok: false, message: "Completa tus datos (DNI/NIE, domicilio y email) antes de enviarlo." };
  if (!parties.tenant) {
    return { ok: false, message: `Falta que ${contract.tenant?.display_name ?? "la otra parte"} complete sus datos (DNI/NIE, domicilio y email) en este contrato.` };
  }
  const { causeProofChecked } = causeProofSchema.parse(input);
  if (isSeasonalKind(kind) && !causeProofChecked) {
    return { ok: false, errors: { causeProof: CAUSE_PROOF_MESSAGE }, message: CAUSE_PROOF_MESSAGE };
  }

  const text = contractToText(
    renderContract(kind, terms, {
      city: contract.listing?.city ?? null,
      contractId: contract.id,
      landlordId: contract.landlord_id,
      tenantId: contract.tenant_id,
      landlord: parties.landlord,
      tenant: parties.tenant,
      coTenants: await getCoTenants(id),
    }),
  );
  if (hasPendingGaps(text)) return { ok: false, message: "Faltan datos en el contrato: revisa la vista previa." };
  const supabase = await createClient();
  // Con tarifa que cobrar, se pide y se guarda el consentimiento antes de enviar.
  const fee = await getContractFee(id);
  const charged = fee.preview && ["pending", "review"].includes(fee.preview.status);
  if (charged) {
    const accepted = z.object({ feeConsent: z.boolean().optional() }).safeParse(input).data?.feeConsent === true;
    if (accepted) {
      const consent = await supabase.rpc("record_contract_consent", { p_contract_id: id, p_version: CONSENT_VERSION });
      if (consent.error) return { ok: false, message: consent.error.message };
    }
    // Sin casilla, la base de datos solo deja enviar si el cobro no está activado en la comunidad.
  }
  const { error } = await supabase.rpc("send_contract", {
    p_contract_id: id,
    p_document_text: text,
    p_cause_proof_checked: isSeasonalKind(kind) && causeProofChecked,
  });
  if (error) return { ok: false, message: error.message };

  const url = `${await getSiteUrl()}/contratos/${id}`;
  if (charged && z.object({ feeConsent: z.literal(true) }).safeParse(input).success) {
    await emailUser(user.id, () =>
      feeConfirmationEmail({ name: contract.landlord?.display_name ?? "", amount: formatPrice(fee.preview!.amount_cents), url }),
    );
  }
  for (const k of await getCoTenants(id)) {
    await emailUser(k.userId, () =>
      contractToSignEmail({
        name: k.displayName,
        landlordName: contract.landlord?.display_name ?? "",
        listingTitle: contract.listing?.title ?? "el anuncio",
        url,
      }),
    );
  }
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

export async function requestSignatureCode(id: string): Promise<ContractResult> {
  if (!uuid.safeParse(id).success) return { ok: false, message: "Contrato no encontrado." };
  const user = await getCurrentUser();
  const contract = user ? await getContract(id) : null;
  if (!user || !contract) return { ok: false, message: "Contrato no encontrado." };
  const failed = { ok: false, message: "No hemos podido enviarte el código. Inténtalo dentro de un rato." };

  const mailer = getMailer();
  if (mailer.name === "console") return failed;
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const secret = getSignalSecret();
  const userAgent = (await headers()).get("user-agent") ?? "desconocido";
  const { data: email, error } = await createAdminClient().rpc("issue_signature_code", {
    p_contract_id: id,
    p_user_id: user.id,
    p_code: code,
    p_ip_hash: secret ? hashSignal(await getClientIp(), secret) : undefined,
    p_ua_hash: secret ? hashSignal(userAgent, secret) : undefined,
  });
  if (error || !email) return { ok: false, message: error?.code === "23514" ? error.message : failed.message };
  try {
    const url = `${await getSiteUrl()}/contratos/${id}`;
    await mailer.send({ to: email, ...signatureCodeEmail({ code, listingTitle: contract.listing?.title ?? "el anuncio", url }) });
  } catch (e) {
    console.error("[firma] no se pudo enviar el código", e);
    return failed;
  }
  return { ok: true, message: `Te hemos enviado un código a ${email}. Vale durante 15 minutos.` };
}

/** Sello de tiempo del contrato firmado, si hay proveedor configurado. Nunca deshace la firma. */
async function stampSignedContract(id: string, data: { document_hash: string | null; landlord_signed_at: string | null; tenant_signed_at: string | null }) {
  const url = process.env.TSA_URL;
  if (!url || !data.document_hash || !data.landlord_signed_at || !data.tenant_signed_at) return;
  try {
    const hash = signedContractHash(data.document_hash, data.landlord_signed_at, data.tenant_signed_at);
    const token = await requestTimestamp(url, hash);
    if (token) await createAdminClient().from("contract_timestamps").insert({ contract_id: id, tsa_url: url, stamped_hash: hash, token });
  } catch (e) {
    console.error("[firma] sin sello de tiempo", e);
  }
}

const signSchema = z.object({
  code: z.string().trim().regex(/^[0-9]{6}$/, { error: "El código son 6 cifras" }).optional(),
  fullName: z.string().trim().min(5, { error: "Escribe tu nombre completo" }).max(120),
  hash: z.string().regex(/^[0-9a-f]{64}$/),
  accept: z.literal(true, { error: "Tienes que confirmar que has leído y aceptas el contrato" }),
});

export async function signContract(id: string, input: unknown): Promise<ContractResult> {
  if (!uuid.safeParse(id).success) return { ok: false, message: "Contrato no encontrado." };
  const parsed = signSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error), message: parsed.error.issues[0]?.message };

  const supabase = await createClient();
  const { data: needsCode } = await supabase.rpc("signature_code_required");
  if (needsCode) {
    if (!parsed.data.code) return { ok: false, errors: { code: "Escribe el código que te hemos enviado" } };
    const { data: valid } = await supabase.rpc("verify_signature_code", { p_contract_id: id, p_code: parsed.data.code });
    if (!valid) return { ok: false, errors: { code: "El código no es correcto o ha caducado. Pide otro." } };
  }
  const { data, error } = await supabase.rpc("sign_contract", {
    p_contract_id: id,
    p_full_name: parsed.data.fullName,
    p_document_hash: parsed.data.hash,
  });
  if (error) return { ok: false, message: error.message };

  if (data?.status === "signed") {
    await stampSignedContract(id, data);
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

/** Piso entero: el casero añade o quita inquilinos entre las personas a las que aceptó. */
export async function addCoTenant(contractId: string, interestId: string): Promise<ContractResult> {
  if (!uuid.safeParse(contractId).success || !uuid.safeParse(interestId).success) return { ok: false, message: "Datos no válidos." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_cosigner", { p_contract_id: contractId, p_interest_id: interestId });
  return error ? { ok: false, message: error.message } : { ok: true, message: "Añadido. Tiene que escribir sus datos en este contrato." };
}

export async function removeCoTenant(contractId: string, userId: string): Promise<ContractResult> {
  if (!uuid.safeParse(contractId).success || !uuid.safeParse(userId).success) return { ok: false, message: "Datos no válidos." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_cosigner", { p_contract_id: contractId, p_user_id: userId });
  return error ? { ok: false, message: error.message } : { ok: true };
}

export async function saveCoTenantDetails(contractId: string, fullName: string, input: unknown): Promise<ContractResult> {
  if (!uuid.safeParse(contractId).success) return { ok: false, message: "Contrato no encontrado." };
  const name = fullName.trim();
  if (name.length < 3 || name.length > 120) return { ok: false, errors: { full_name: "Escribe tu nombre y apellidos" }, message: "Revisa los campos marcados." };
  const parsed = partyDetailsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error), message: "Revisa los campos marcados." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_cosigner_details", {
    p_contract_id: contractId,
    p_full_name: name,
    p_id_type: parsed.data.id_type,
    p_id_number: parsed.data.id_number,
    p_address: parsed.data.address,
    p_email: parsed.data.email,
  });
  return error ? { ok: false, message: error.message } : { ok: true, message: "Tus datos están guardados." };
}

export async function signAsCoTenant(contractId: string, input: { fullName: string; hash: string; accept: boolean; code?: string }): Promise<ContractResult> {
  if (!uuid.safeParse(contractId).success) return { ok: false, message: "Contrato no encontrado." };
  if (!input.accept) return { ok: false, message: "Marca que has leído el contrato y lo aceptas." };
  const supabase = await createClient();
  if (input.code !== undefined) {
    const { data: valid } = await supabase.rpc("verify_signature_code", { p_contract_id: contractId, p_code: input.code.trim() });
    if (!valid) return { ok: false, errors: { code: "El código no es correcto o ha caducado" }, message: "Revisa el código." };
  }
  const { error } = await supabase.rpc("sign_cosigner", {
    p_contract_id: contractId,
    p_full_name: input.fullName.slice(0, 200),
    p_document_hash: input.hash.slice(0, 100),
  });
  return error ? { ok: false, message: error.message } : { ok: true };
}

/** Quien alquila propone que se busque sustituto; el casero responde. No cambia el contrato. */
export async function requestSubstitute(contractId: string, leaveOn: string, note: string): Promise<ContractResult> {
  if (!uuid.safeParse(contractId).success || !z.iso.date().safeParse(leaveOn).success) return { ok: false, message: "Pon la fecha en la que te irías." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("request_substitute", { p_contract_id: contractId, p_leave_on: leaveOn, p_note: note.slice(0, 500) });
  return error ? { ok: false, message: error.message } : { ok: true, message: "Enviado a tu casero." };
}

export async function answerSubstitute(contractId: string, accept: boolean): Promise<ContractResult> {
  if (!uuid.safeParse(contractId).success) return { ok: false, message: "Contrato no encontrado." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("answer_substitute", { p_contract_id: contractId, p_accept: accept === true });
  return error ? { ok: false, message: error.message } : { ok: true };
}
