import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database.types";

/**
 * Copia de los datos de una persona (derecho de acceso y portabilidad, arts. 15
 * y 20 RGPD). Se lee con SU sesión, así que RLS garantiza que solo sale lo que
 * ya puede ver: nada de otras personas salvo lo imprescindible para entender
 * sus conversaciones y reseñas (ids).
 */
export async function buildDataExport(supabase: SupabaseClient<Database>, user: { id: string; email: string | null }) {
  const uid = user.id;
  const [profile, listings, interests, messages, stays, participations, written, received, notifications, blocks, reports, contracts, myContractDetails, inventories, inventoryItems, deposits, depositEvents, settlements, settlementItems, suspensions, signatures, fees, card, moveOuts, coTenancy, substitutions, pushDevices, terms, consents, savedSearches] =
    await Promise.all([
      supabase.from("profiles").select("*").eq("id", uid).maybeSingle(),
      supabase.from("listings").select("*, address:listing_addresses(address_line, floor_door, postal_code), archive:listing_archives(archived_at)").eq("owner_id", uid),
      supabase.from("interests").select("id, listing_id, from_user, status, message, created_at, updated_at"),
      supabase.from("messages").select("id, interest_id, body, created_at").eq("sender_id", uid),
      supabase.from("stays").select("*").or(`host_id.eq.${uid},guest_id.eq.${uid}`),
      supabase.from("stay_participants").select("*").eq("user_id", uid),
      supabase.from("reviews").select("*").eq("author_id", uid),
      supabase.from("reviews").select("*").eq("subject_user_id", uid).lte("published_at", new Date().toISOString()),
      supabase.from("notifications").select("*").eq("user_id", uid),
      supabase.from("blocks").select("*").eq("blocker_id", uid),
      supabase.from("reports").select("id, reason, details, status, created_at, target_listing_id, target_user_id, target_review_id").eq("reporter_id", uid),
      supabase
        .from("contracts")
        .select("id, kind, status, template_version, terms, document_text, document_hash, sent_at, landlord_signed_at, landlord_signature, landlord_signed_name, tenant_signed_at, tenant_signature, tenant_signed_name, signed_at, cancelled_at, cause_proof_confirmed_at, personal_data_deleted_at, landlord_id, tenant_id, listing_id, stay_id, created_at")
        .or(`landlord_id.eq.${uid},tenant_id.eq.${uid}`),
      // Mis datos en cada contrato (DNI/NIE, domicilio y email): solo los míos.
      supabase.from("contract_parties").select("contract_id, role, id_type, id_number, address, email, updated_at").eq("user_id", uid),
      // Del anexo, solo los datos del fichero (el documento se descarga desde el contrato).
      supabase.from("contract_inventories").select("*"),
      supabase.from("inventory_items").select("id, inventory_id, area, name, condition, notes, photos, created_by, created_at"),
      // Sin la ruta del resguardo (el documento no se expone por la API).
      supabase
        .from("contract_deposits")
        .select("contract_id, status, deposited_on, receipt_number, has_receipt, deposit_recorded_at, keys_declared_on, keys_declared_at, keys_confirmed_at, keys_confirmation, return_due_on, return_marked_on, return_marked_at, return_response, return_response_at, returned_amount"),
      supabase.from("contract_deposit_events").select("contract_id, kind, actor_id, data, created_at"),
      supabase.from("contract_settlements").select("*"),
      supabase.from("settlement_items").select("*"),
      supabase.from("account_suspensions").select("reason, suspended_at, lifted_at").eq("user_id", uid),
      // Constancia de mis firmas (email al que se envió el código y fechas).
      supabase.from("signature_evidence").select("contract_id, role, signed_at, document_hash, email, code_sent_at, code_verified_at").eq("user_id", uid),
      supabase.from("contract_fees").select("contract_id, amount_cents, status, charge_on, charged_at").eq("landlord_id", uid),
      supabase.from("billing_cards").select("brand, last4, saved_at").eq("user_id", uid),
      supabase.from("move_out_records").select("*"),
      supabase.from("contract_cosigners").select("contract_id, full_name, id_type, id_number, address, email, signed_at").eq("user_id", uid),
      supabase.from("substitution_requests").select("*").eq("requested_by", uid),
      supabase.from("push_devices").select("platform, updated_at").eq("user_id", uid),
      supabase.from("terms_acceptances").select("version, accepted_at").eq("user_id", uid),
      supabase.from("billing_consents").select("kind, amount_cents, text_version, accepted_at").eq("user_id", uid),
      supabase.from("saved_searches").select("filters, email, created_at").eq("user_id", uid),
    ]);

  return {
    generado: new Date().toISOString(),
    nota:
      "Copia de tus datos en Hommie. Incluye tu perfil, tus anuncios con su dirección, tus conversaciones (tus mensajes), " +
      "tus estancias, tus contratos con sus inventarios y el seguimiento de la fianza y su liquidación (las fotos se descargan desde cada inventario), las reseñas que has escrito y las ya publicadas sobre ti. " +
      "No incluye datos de otras personas, salvo los que constan en el texto de los contratos que habéis firmado (nombre, DNI/NIE, domicilio y email de cada parte).",
    cuenta: { id: uid, email: user.email },
    perfil: profile.data,
    anuncios: listings.data ?? [],
    intereses: interests.data ?? [],
    mis_mensajes: messages.data ?? [],
    estancias: stays.data ?? [],
    participaciones_como_companero: participations.data ?? [],
    resenas_escritas: written.data ?? [],
    resenas_recibidas_publicadas: received.data ?? [],
    avisos: notifications.data ?? [],
    bloqueos: blocks.data ?? [],
    denuncias_hechas: reports.data ?? [],
    // El texto de un contrato pendiente de firma no se descarga: se puede leer en su pantalla.
    contratos: (contracts.data ?? []).map((c) => (c.status === "sent" ? { ...c, document_text: null } : c)),
    mis_datos_en_los_contratos: myContractDetails.data ?? [],
    inventarios: inventories.data ?? [],
    elementos_de_inventario: inventoryItems.data ?? [],
    seguimiento_de_la_fianza: deposits.data ?? [],
    cronologia_de_la_fianza: depositEvents.data ?? [],
    liquidaciones_de_la_fianza: settlements.data ?? [],
    partidas_de_las_liquidaciones: settlementItems.data ?? [],
    suspensiones_de_la_cuenta: suspensions.data ?? [],
    constancia_de_mis_firmas: signatures.data ?? [],
    tarifas_de_hommie: fees.data ?? [],
    tarjeta_guardada: card.data ?? [],
    actas_de_salida: moveOuts.data ?? [],
    contratos_como_inquilino_adicional: coTenancy.data ?? [],
    sustitutos_propuestos: substitutions.data ?? [],
    moviles_con_avisos: pushDevices.data ?? [],
    condiciones_aceptadas: terms.data ?? [],
    consentimientos_de_pago: consents.data ?? [],
    alertas: savedSearches.data ?? [],
  };
}
