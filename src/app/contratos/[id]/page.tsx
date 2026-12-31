import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { ContractFeeCard } from "@/components/billing/contract-fee";
import { CoTenantDetailsForm, CoTenantsManager } from "@/components/contracts/co-tenants";
import { SubstituteBox } from "@/components/contracts/substitute-box";
import { ContractEditor } from "@/components/contracts/contract-editor";
import { PartyDetailsForm } from "@/components/contracts/contract-parties";
import { ContractSign } from "@/components/contracts/contract-sign";
import { ContractText } from "@/components/contracts/contract-text";
import { TensionedZoneNotice } from "@/components/listings/tensioned-zone-notice";
import { DepositGuide } from "@/components/contracts/deposit-guide";
import { DepositSection } from "@/components/contracts/deposit-section";
import { PrintButton } from "@/components/contracts/print-button";
import { PastDatesNotice } from "@/components/stays/past-dates-notice";
import { getCurrentUser } from "@/lib/auth";
import { formatPrice, getContractFee } from "@/lib/billing/queries";
import { isGalicia } from "@/lib/contracts/availability";
import { isTensionedZone } from "@/lib/listings/tensioned-zones";
import { getDepositView } from "@/lib/contracts/deposit-queries";
import { madridToday } from "@/lib/contracts/deposit-tracking";
import { pastDates, pastDatesNotice } from "@/lib/stays/past-dates";
import { STAGE_LABELS, STAGE_SLUGS, INVENTORY_STAGES } from "@/lib/contracts/inventory";
import { listContractInventories } from "@/lib/contracts/inventory-queries";
import { getContract, getContractParties, getCoTenants } from "@/lib/contracts/queries";
import { CAUSE_PROOF_TENANT_TEXT, CONTRACT_KIND_LABELS, isSeasonalKind, type AnyContractKind } from "@/lib/contracts/schema";
import { signatureLabel } from "@/lib/contracts/signature";
import { getSignatureInfo } from "@/lib/contracts/signature-queries";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Contrato", robots: { index: false } };

const STATUS_LABELS = { draft: "Borrador", sent: "Pendiente de firma", signed: "Firmado", cancelled: "Cancelado" } as const;
const dateTime = new Intl.DateTimeFormat("es-ES", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Madrid" });

const cancelDate = new Intl.DateTimeFormat("es-ES", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Madrid" });

/** Quién canceló el contrato y cuándo (auditoría, menor 22). */
function cancelledText(
  c: { cancelled_at: string | null; cancelled_by: string | null; landlord_id: string; landlord?: { display_name: string } | null; tenant?: { display_name: string } | null },
  me: string,
): string {
  const when = c.cancelled_at ? ` el ${cancelDate.format(new Date(c.cancelled_at))}` : "";
  if (!c.cancelled_by) return `Este contrato se canceló${when}.`;
  if (c.cancelled_by === me) return `Cancelaste este contrato${when}.`;
  const who = (c.cancelled_by === c.landlord_id ? c.landlord?.display_name : c.tenant?.display_name) || "La otra parte";
  return `${who} canceló este contrato${when}.`;
}

export default async function ContractPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/entrar?next=/contratos/${id}`);
  if (!z.uuid().safeParse(id).success) notFound();
  const c = await getContract(id);
  if (!c) notFound();

  const isLandlord = c.landlord_id === user.id;
  const terms = (c.terms ?? {}) as Record<string, unknown>;
  const coTenants = await getCoTenants(c.id);
  // Inquilino adicional de un piso entero: lee y firma; lo demás lo lleva el principal.
  const me = c.tenant_id !== user.id && !isLandlord ? coTenants.find((k) => k.userId === user.id) : undefined;
  const myName = String(me ? (me.fullName ?? "") : ((isLandlord ? terms.landlord_name : terms.tenant_name) ?? ""));
  const iSigned = Boolean(me ? me.signedAt : isLandlord ? c.landlord_signed_at : c.tenant_signed_at);
  const coPending = coTenants.filter((k) => !k.signedAt);
  // Temporales encadenados con la misma persona: solo se avisa.
  const previousSeasonal =
    isLandlord && c.status === "draft"
      ? ((
          await (await createClient())
            .from("contracts")
            .select("id", { count: "exact", head: true })
            .eq("landlord_id", c.landlord_id)
            .eq("tenant_id", c.tenant_id)
            .eq("status", "signed")
            .in("kind", ["flat_seasonal", "room_seasonal"])
        ).count ?? 0)
      : 0;
  const substitute =
    c.status === "signed" && !me
      ? (await (await createClient()).from("substitution_requests").select("leave_on, note, status").eq("contract_id", c.id).maybeSingle()).data
      : null;
  const candidates =
    isLandlord && c.status === "draft" && c.kind.startsWith("flat")
      ? ((await (await createClient()).rpc("cosigner_candidates", { p_contract_id: c.id })).data ?? [])
      : [];
  const today = madridToday();
  // Fechas pasadas (auditoría 4B): aviso visible antes de firmar.
  const { needsCode, evidence, stamp } = await getSignatureInfo(c.id);
  const feeData = await getContractFee(c.id);
  const feeCard = <ContractFeeCard contractId={c.id} data={feeData} isLandlord={isLandlord} contractStatus={c.status} today={today} />;
  const lateNotice =
    c.status === "sent" ? pastDatesNotice("contract", pastDates(String(terms.start_date ?? ""), String(terms.end_date ?? ""), today)) : null;
  const parties = await getContractParties(c.id);
  const myRole = isLandlord ? "landlord" : "tenant";
  const myDetails = parties[myRole] ?? { id_number: "", address: "", email: user.email ?? "" };
  const seasonal = isSeasonalKind(c.kind);
  const inventories = c.status === "signed" ? await listContractInventories(c.id) : [];
  const deposit = await (c.status === "signed" && !me ? getDepositView(c, isLandlord) : Promise.resolve(null));
  const entryLocked = inventories.some((i) => i.stage === "entry" && i.locked_at);
  const inventoryStatus = (stage: (typeof INVENTORY_STAGES)[number]) => {
    const inv = inventories.find((i) => i.stage === stage);
    if (!inv) return stage === "exit" && !entryLocked ? "Disponible tras confirmar la entrada" : "Sin empezar";
    if (inv.locked_at) return "Confirmado por los dos";
    const mine = isLandlord ? inv.landlord_confirmed_at : inv.tenant_confirmed_at;
    const theirs = isLandlord ? inv.tenant_confirmed_at : inv.landlord_confirmed_at;
    return mine ? "Falta la otra parte" : theirs ? "Te toca confirmarlo" : "En curso";
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:py-10">
      <div className="flex flex-wrap items-baseline justify-between gap-3 print:hidden">
        <div>
          <Link href="/contratos" className="text-sm font-medium text-brand underline">
            ← Mis contratos
          </Link>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight">
            Contrato · {c.listing?.title ?? "anuncio cerrado"}
          </h1>
          <p className="text-sm text-muted">
            {CONTRACT_KIND_LABELS[c.kind as AnyContractKind]} · entre {c.landlord?.display_name} y {c.tenant?.display_name} ·{" "}
            <strong>{STATUS_LABELS[c.status]}</strong>
          </p>
        </div>
        {c.interest_id ? (
          <Link href={`/mensajes/${c.interest_id}`} className="text-sm font-semibold text-brand underline">
            Ir a la conversación
          </Link>
        ) : null}
      </div>

      {c.status === "draft" && isLandlord && isTensionedZone(c.listing?.city) ? (
        // RDL 29/2026: solo informa (no calcula ni limita el precio).
        <div className="max-w-2xl">
          <TensionedZoneNotice context="contract" />
        </div>
      ) : null}
      {c.status === "draft" && isLandlord ? <div className="max-w-2xl">{feeCard}</div> : null}
      {previousSeasonal >= 2 ? (
        <p className="max-w-2xl rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950" role="note">
          Con esta persona ya tienes {previousSeasonal} contratos temporales firmados. Encadenar temporales puede hacer que se consideren vivienda habitual: consúltalo antes de enviar otro.
        </p>
      ) : null}
      {c.status === "draft" && isLandlord && (candidates.length || coTenants.length) ? (
        <CoTenantsManager
          contractId={c.id}
          coTenants={coTenants.map((k) => ({ userId: k.userId, displayName: k.displayName, ready: Boolean(k.fullName && k.details) }))}
          candidates={candidates.map((x) => ({ interestId: x.interest_id, name: x.display_name }))}
        />
      ) : null}
      {c.status === "draft" && isLandlord ? (
        <ContractEditor
          contractId={c.id}
          listingKind={c.kind.startsWith("room") ? "room" : "flat"}
          province={c.listing?.province ?? null}
          initialKind={c.kind}
          initialTerms={terms}
          meta={{ city: c.listing?.city ?? null, landlordId: c.landlord_id, tenantId: c.tenant_id, coTenants }}
          today={today}
          myDetails={myDetails}
          tenantDetails={parties.tenant}
          tenantName={c.tenant?.display_name ?? "La otra parte"}
          feeLabel={feeData.preview && ["pending", "review"].includes(feeData.preview.status) ? formatPrice(feeData.preview.amount_cents) : null}
        />
      ) : c.status === "draft" && me ? (
        <div className="max-w-2xl space-y-4">
          <p className="rounded-2xl bg-surface p-4 text-muted">
            {c.landlord?.display_name} está preparando el contrato. Te avisaremos cuando esté listo para firmar.
          </p>
          <CoTenantDetailsForm contractId={c.id} initialName={me.fullName ?? ""} initial={me.details ?? { id_number: "", address: "", email: user.email ?? "" }} />
        </div>
      ) : c.status === "draft" ? (
        <div className="max-w-2xl space-y-4">
          <p className="rounded-2xl bg-surface p-4 text-muted">
            {c.landlord?.display_name} está preparando el contrato. Te avisaremos cuando esté listo para firmar.
            {parties.tenant ? " Ya tiene tus datos; puedes corregirlos hasta que te lo envíe." : " Antes de enviártelo necesita tus datos."}
          </p>
          <PartyDetailsForm contractId={c.id} initial={myDetails} />
          {seasonal ? (
            // RDL 29/2026 (bloque 3): la causa se acredita con un justificante que se entrega al casero, no en Hommie.
            <p className="rounded-2xl border border-border p-4 text-sm" data-testid="cause-proof-tenant">
              {CAUSE_PROOF_TENANT_TEXT}
            </p>
          ) : null}
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
          {c.document_text ? (
            <ContractText text={c.document_text} printable={c.status === "signed"} />
          ) : c.personal_data_deleted_at ? (
            <p className="rounded-2xl bg-surface p-4 text-sm text-muted" data-testid="contract-text-deleted">
              El texto de este contrato se borró a los 30 días de cancelarse, con el DNI/NIE y el domicilio de las partes. Queda solo la constancia de la cancelación.
            </p>
          ) : null}
          <aside className="space-y-4">
            {feeCard}
            {lateNotice ? <PastDatesNotice notice={lateNotice} /> : null}
            {c.status === "sent" ? (
              !me && coPending.length ? (
                <p role="status" className="rounded-2xl bg-surface p-4 text-sm print:hidden">
                  Antes tienen que firmar: {coPending.map((k) => k.displayName).join(", ")}.
                </p>
              ) : (
                <ContractSign contractId={c.id} hash={c.document_hash ?? ""} expectedName={myName} canSign={!iSigned} needsCode={needsCode} coTenant={Boolean(me)} />
              )
            ) : null}
            {c.status === "signed" ? (
              <div className="space-y-3 rounded-3xl bg-emerald-50 p-5 text-emerald-950 ring-1 ring-emerald-200 print:hidden">
                <p className="font-bold">Firmado por las dos partes.</p>
                <p className="text-sm">La estancia ha quedado confirmada. Cuando llegue el momento, podréis dejar vuestras reseñas.</p>
                <PrintButton />
              </div>
            ) : null}
            {c.status === "signed" && !me ? (
              <section aria-label="Inventario" className="space-y-3 rounded-3xl border border-border p-5 text-sm print:hidden">
                <h2 className="font-bold">Inventario con fotos</h2>
                <p className="text-muted">Anotad juntos el estado de la vivienda al entrar y al salir. Sirve para devolver la fianza sin discusiones.</p>
                <ul className="space-y-2">
                  {INVENTORY_STAGES.map((stage) => (
                    <li key={stage}>
                      <Link href={`/contratos/${c.id}/inventario/${STAGE_SLUGS[stage]}`} className="font-semibold text-brand underline">
                        {STAGE_LABELS[stage]}
                      </Link>{" "}
                      <span className="text-muted">· {inventoryStatus(stage)}</span>
                    </li>
                  ))}
                </ul>
                <Link href={`/contratos/${c.id}/acta`} className="inline-block font-semibold text-brand underline">
                  Acta de salida
                </Link>
              </section>
            ) : null}
            {c.status === "signed" && !me && (!isLandlord || substitute) ? (
              <SubstituteBox contractId={c.id} isLandlord={isLandlord} request={substitute} listingPath={c.listing ? `/anuncios/${c.listing.id}` : null} />
            ) : null}
            {isLandlord && (c.status === "signed" || c.status === "sent") ? (
              <DepositGuide province={c.listing?.province ?? null} deposit={Number(terms.deposit ?? 0)} kind={c.kind} />
            ) : null}
            {c.status === "cancelled" ? (
              <p className="rounded-2xl bg-surface p-4 text-sm text-muted" data-testid="contract-cancelled">
                {cancelledText(c, user.id)} Ya no se puede firmar.
                {c.document_text ? " Su texto, con el DNI/NIE y el domicilio de las partes, se borrará a los 30 días de la cancelación." : ""}
              </p>
            ) : null}
            <section aria-label="Registro de firmas" className="space-y-2 rounded-3xl border border-border p-5 text-sm">
              <h2 className="font-bold">Registro de firmas</h2>
              <p>Enviado: {c.sent_at ? dateTime.format(new Date(c.sent_at)) : "—"}</p>
              {seasonal && c.cause_proof_confirmed_at ? (
                <p>Justificante de la causa: la parte arrendadora marcó que lo había recibido y comprobado · {dateTime.format(new Date(c.cause_proof_confirmed_at))}</p>
              ) : null}
              <p>
                Parte arrendadora: {c.landlord_signed_at ? `${signatureLabel(c.landlord_signed_name, terms.landlord_name, c.landlord_signature)} · ${dateTime.format(new Date(c.landlord_signed_at))}` : "pendiente"}
              </p>
              <p>
                Parte arrendataria: {c.tenant_signed_at ? `${signatureLabel(c.tenant_signed_name, terms.tenant_name, c.tenant_signature)} · ${dateTime.format(new Date(c.tenant_signed_at))}` : "pendiente"}
              </p>
              {coTenants.map((k) => (
                <p key={k.userId}>
                  Parte arrendataria: {k.signedAt ? `${k.fullName} · ${dateTime.format(new Date(k.signedAt))}` : `${k.fullName ?? k.displayName} · pendiente`}
                </p>
              ))}
              {evidence.map((e) =>
                e.code_verified_at ? (
                  <p key={`${e.role}-${e.email}`} className="text-xs text-muted">
                    Parte {e.role === "landlord" ? "arrendadora" : "arrendataria"}: firmó con el código enviado a {e.email}.
                  </p>
                ) : null,
              )}
              {stamp ? <p className="text-xs text-muted">Sellado de tiempo el {dateTime.format(new Date(stamp.created_at))}.</p> : null}
              <p className="break-all text-xs text-muted">Huella del texto (SHA-256): {c.document_hash}</p>
            </section>
          </aside>
        </div>
      )}

      {deposit ? (
        <DepositSection
          contractId={c.id}
          deposit={Number(terms.deposit ?? 0)}
          view={deposit}
          isLandlord={isLandlord}
          contractKind={c.kind}
          isGalicia={isGalicia(c.listing?.province)}
          otherName={(isLandlord ? c.tenant?.display_name : c.landlord?.display_name) ?? "La otra parte"}
        />
      ) : null}
    </div>
  );
}
