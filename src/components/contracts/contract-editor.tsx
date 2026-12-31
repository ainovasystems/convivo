"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";

import { cancelContract, saveContractDraft, sendContract, type ContractResult } from "@/app/contratos/actions";
import { PartyDetailsFields } from "@/components/contracts/contract-parties";
import { ContractText } from "@/components/contracts/contract-text";
import { PastDatesNotice } from "@/components/stays/past-dates-notice";
import { SelectField, TextAreaField, TextField } from "@/components/ui/field";
import { buttonClass } from "@/components/ui/submit-button";
import { CONSENT_MISSING, CONTRACT_CONSENT_LABEL } from "@/lib/billing/consent";
import { PARTY_DETAILS_HINT, partyDetailsSchema, type PartyDetails } from "@/lib/contracts/parties";
import {
  CAUSE_PROOF_LABEL,
  CAUSE_PROOF_MESSAGE,
  ENERGY_RATINGS,
  ENERGY_RATING_LABELS,
  FREE_CLAUSE_HINT,
  GUARANTEE_MAX_MONTHS,
  NO_CAUSE_MESSAGE,
  REGIME_LABELS,
  SEASONAL_CAUSE_LABELS,
  SEASONAL_CAUSES,
  TEMPLATE_REVIEWED_ON,
  contractKindErrors,
  contractTermsSchema,
  currentKind,
  guaranteeMax,
  isSeasonalKind,
  kindFor,
  regimeOf,
  type ContractRegime,
} from "@/lib/contracts/schema";
import { contractToText, hasPendingGaps, longDate, renderContract, type ContractMeta } from "@/lib/contracts/templates";
import { formatMoney } from "@/lib/money";
import { fieldErrors } from "@/lib/validation/profile";
import { hasTensionedAreas, isTensionedZone } from "@/lib/listings/tensioned-zones";
import { PRIVATE_TEXT_HINT } from "@/lib/moderation/personal-data";
import { pastDates, pastDatesNotice } from "@/lib/stays/past-dates";

type Values = Record<string, string | boolean>;

const asString = (v: unknown) => (v === null || v === undefined ? "" : String(v));

export function ContractEditor({
  contractId,
  listingKind,
  province,
  initialKind,
  initialTerms,
  meta,
  today,
  myDetails,
  tenantDetails,
  tenantName,
  feeLabel,
}: {
  contractId: string;
  listingKind: "room" | "flat";
  province: string | null;
  initialKind: string;
  initialTerms: Record<string, unknown>;
  meta: Pick<ContractMeta, "city" | "landlordId" | "tenantId" | "coTenants">;
  /** Hoy en España (AAAA-MM-DD), calculado en el servidor. */
  today: string;
  /** Mis datos ya guardados (o, si no los hay, el email de mi cuenta para empezar). */
  myDetails: PartyDetails;
  /** Datos de la parte arrendataria (los escribe ella); null mientras no los complete. */
  tenantDetails: PartyDetails | null;
  tenantName: string;
  /** Importe de la tarifa si este contrato se va a cobrar; null si es gratis. */
  feeLabel: string | null;
}) {
  const router = useRouter();
  const [regime, setRegime] = useState<ContractRegime>(regimeOf(currentKind(initialKind, listingKind)));
  const kind = kindFor(listingKind, regime);
  const [me, setMe] = useState<PartyDetails>(myDetails);
  const [v, setV] = useState<Values>(() => ({
    landlord_name: asString(initialTerms.landlord_name),
    tenant_name: asString(initialTerms.tenant_name),
    address: asString(initialTerms.address),
    room_description: asString(initialTerms.room_description),
    monthly_rent: asString(initialTerms.monthly_rent),
    additional_guarantee: asString(initialTerms.additional_guarantee ?? ""),
    payment_day: asString(initialTerms.payment_day || 5),
    start_date: asString(initialTerms.start_date),
    end_date: asString(initialTerms.end_date),
    bills_included: Boolean(initialTerms.bills_included),
    bills_note: asString(initialTerms.bills_note),
    furnished: initialTerms.furnished !== false,
    seasonal_cause: asString(initialTerms.seasonal_cause),
    seasonal_reason: asString(initialTerms.seasonal_reason),
    house_rules: asString(initialTerms.house_rules),
    extra_clauses: asString(initialTerms.extra_clauses),
    landlord_is_company: Boolean(initialTerms.landlord_is_company),
    company_tax_id: asString(initialTerms.company_tax_id),
    company_representative: asString(initialTerms.company_representative),
    energy_consumption: asString(initialTerms.energy_consumption),
    energy_emissions: asString(initialTerms.energy_emissions),
    previous_rent: asString(initialTerms.previous_rent),
    reference_index: asString(initialTerms.reference_index),
  }));
  const tensioned = isTensionedZone(meta.city);
  const tensionedCommunity = hasTensionedAreas(province);
  // Temporal: el casero confirma que ha recibido y comprobado el justificante (no se sube a Hommie).
  const [causeProofChecked, setCauseProofChecked] = useState(false);
  const [result, setResult] = useState<ContractResult | null>(null);
  const [feeConsent, setFeeConsent] = useState(false);
  const [pending, startTransition] = useTransition();

  const parsed = useMemo(() => contractTermsSchema.safeParse(v), [v]);
  const meParsed = useMemo(() => partyDetailsSchema.safeParse(me), [me]);
  const meErrors: Record<string, string> = meParsed.success
    ? {}
    : Object.fromEntries(
        Object.entries(fieldErrors(meParsed.error))
          // Un campo vacío no se marca mientras se escribe: se dice al enviar.
          .filter(([k]) => (me[k as keyof PartyDetails] ?? "").trim() !== "")
          .map(([k, msg]) => [`me_${k}`, msg]),
      );
  const errors: Record<string, string> = {
    ...(parsed.success ? contractKindErrors(kind, parsed.data, tensioned) : fieldErrors(parsed.error)),
    ...meErrors,
    ...(result?.errors ?? {}),
  };
  const seasonal = isSeasonalKind(kind);
  const preview = parsed.success
    ? contractToText(
        renderContract(kind, parsed.data, {
          ...meta,
          contractId,
          landlord: meParsed.success ? meParsed.data : null,
          tenant: tenantDetails,
        }),
      )
    : null;
  const rent = Number(v.monthly_rent) || 0;
  const blockers = [
    ...(!meParsed.success ? ["Completa tus datos (DNI/NIE, domicilio y email)."] : []),
    ...(!tenantDetails ? [`Falta que ${tenantName} complete sus datos (DNI/NIE, domicilio y email) en este contrato. Díselo en la conversación.`] : []),
    ...(seasonal && !causeProofChecked ? [CAUSE_PROOF_MESSAGE] : []),
    ...(feeLabel && !feeConsent ? [CONSENT_MISSING] : []),
  ];
  const canSend = !!preview && !hasPendingGaps(preview) && parsed.success && Object.keys(contractKindErrors(kind, parsed.data, tensioned)).length === 0 && blockers.length === 0;
  // Fechas pasadas (auditoría 4B): se avisa aquí y otra vez al pulsar «Enviar para firmar».
  const lateNotice = pastDatesNotice("contract", pastDates(v.start_date as string, v.end_date as string, today));

  const set = (key: string, value: string | boolean) => {
    setResult(null);
    setV((old) => ({ ...old, [key]: value }));
  };
  const text = (key: string, label: string, extra: Record<string, unknown> = {}) => (
    <TextField id={key} label={label} value={v[key] as string} onChange={(e) => set(key, e.target.value)} error={errors[key]} {...extra} />
  );
  const payload = () => ({ kind, terms: v, me });
  const sendPayload = () => ({ ...payload(), causeProofChecked: seasonal && causeProofChecked, feeConsent: Boolean(feeLabel) && feeConsent });
  const run = (fn: () => Promise<ContractResult>, refresh = false) =>
    startTransition(async () => {
      const r = await fn();
      setResult(r);
      if (r.ok && refresh) router.refresh();
    });

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <form className="space-y-6" onSubmit={(e) => e.preventDefault()} noValidate>
        <SelectField
          id="kind"
          label="Tipo de contrato"
          options={(["habitual", "seasonal"] as const).map((r) => ({ value: r, label: REGIME_LABELS[r] }))}
          placeholder="Elige el tipo"
          value={regime}
          onChange={(e) => {
            setResult(null);
            setRegime((e.target.value || "habitual") as ContractRegime);
          }}
          hint={`Temporal solo con una causa concreta (estudios, trabajo, tratamiento médico, obras u otra), acreditada con un justificante que te da el inquilino; dura más de 31 días y hasta 12 meses. Plantilla revisada el ${longDate(TEMPLATE_REVIEWED_ON[kind])}.`}
        />
        <fieldset className="space-y-4">
          <legend className="text-lg font-semibold">Las partes</legend>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={v.landlord_is_company as boolean} onChange={(e) => set("landlord_is_company", e.target.checked)} className="size-4 accent-[var(--brand)]" />
            Alquilo como sociedad (empresa)
          </label>
          {v.landlord_is_company
            ? text("landlord_name", "Razón social (parte arrendadora)", { hint: "Tal como figura en el registro. Tendrás que escribirla igual para firmar." })
            : text("landlord_name", "Tu nombre y apellidos (parte arrendadora)", { autoComplete: "name", hint: "Tal como figuran en tu documento de identidad." })}
          {v.landlord_is_company ? (
            <>
              {text("company_tax_id", "NIF de la sociedad")}
              {text("company_representative", "Quién firma por la sociedad", { hint: "Nombre y apellidos. Debajo van sus datos." })}
            </>
          ) : null}
          <p className="text-sm text-muted">{PARTY_DETAILS_HINT}</p>
          <PartyDetailsFields
            values={me}
            prefix="me_"
            onChange={(key, value) => {
              setResult(null);
              setMe((old) => ({ ...old, [key]: value }));
            }}
            errors={errors}
          />
          {text("tenant_name", "Nombre y apellidos de la parte arrendataria", { hint: "Confírmalo con la otra persona: tendrá que escribirlo igual para firmar." })}
          <p className="text-sm" data-testid="tenant-details-status">
            {tenantDetails
              ? `${tenantName} ya ha completado sus datos (DNI/NIE, domicilio y email).`
              : `${tenantName} todavía no ha completado sus datos (DNI/NIE, domicilio y email). Los escribe en este contrato; le hemos avisado.`}
          </p>
        </fieldset>
        <fieldset className="space-y-4">
          <legend className="text-lg font-semibold">La vivienda</legend>
          {text("address", "Dirección completa", { hint: "Calle, número, piso, código postal y ciudad." })}
          {listingKind === "room" ? text("room_description", "Qué habitación (opcional)", { hint: "Por ejemplo: la habitación exterior con balcón." }) : null}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={v.furnished as boolean} onChange={(e) => set("furnished", e.target.checked)} className="size-4 accent-[var(--brand)]" />
            Amueblada
          </label>
        </fieldset>
        <fieldset className="space-y-4">
          <legend className="text-lg font-semibold">Certificado energético</legend>
          <p className="text-sm text-muted">Es obligatorio entregarlo al inquilino. Copia aquí las dos letras y dale una copia con sus recomendaciones.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            {(["energy_consumption", "energy_emissions"] as const).map((key) => (
              <SelectField
                key={key}
                id={key}
                label={key === "energy_consumption" ? "Consumo de energía" : "Emisiones"}
                options={ENERGY_RATINGS.map((r) => ({ value: r, label: ENERGY_RATING_LABELS[r] }))}
                placeholder="Elige la letra"
                value={v[key] as string}
                onChange={(e) => set(key, e.target.value)}
                error={errors[key]}
              />
            ))}
          </div>
        </fieldset>
        {tensioned || tensionedCommunity ? (
          <fieldset className="space-y-4">
            <legend className="text-lg font-semibold">Zona tensionada</legend>
            <p className="text-sm text-muted">
              {tensioned
                ? "La ley obliga a informar por escrito de estos dos datos."
                : "Rellénalo solo si tu municipio está declarado zona tensionada."}
            </p>
            {text("previous_rent", "Renta anterior (€/mes)", { type: "number", inputMode: "numeric", min: 0, hint: "La del último alquiler como vivienda en los cinco años anteriores. Pon 0 si no hubo ninguno." })}
            {text("reference_index", "Índice de referencia de precios", { hint: "El valor o el intervalo que da el índice oficial para esta vivienda." })}
          </fieldset>
        ) : null}
        <fieldset className="space-y-4">
          <legend className="text-lg font-semibold">Dinero y fechas</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            {text("monthly_rent", "Renta (€/mes)", { type: "number", inputMode: "numeric", min: 1 })}
            <div className="space-y-1" data-testid="deposit-fixed">
              <p className="text-sm font-semibold">Fianza</p>
              <p className="py-2">Una mensualidad{rent > 0 ? `: ${formatMoney(rent)}` : ""}</p>
              <p className="text-sm text-muted">La fianza es siempre de una mensualidad de renta.</p>
            </div>
            {text("additional_guarantee", "Garantía adicional (€, opcional)", {
              type: "number",
              inputMode: "numeric",
              min: 0,
              hint: `No es fianza: va en una cláusula aparte. Como mucho ${GUARANTEE_MAX_MONTHS[regime] === 1 ? "una mensualidad" : "dos mensualidades"}${rent > 0 ? ` (${formatMoney(guaranteeMax(kind, rent))})` : ""}.`,
            })}
            {text("payment_day", "Pagar antes del día", { type: "number", inputMode: "numeric", min: 1, max: 28 })}
            {text("start_date", "Entrada", { type: "date" })}
            {text("end_date", seasonal ? "Fin" : "Fin (opcional)", { type: "date" })}
          </div>
          {lateNotice ? <PastDatesNotice notice={lateNotice} /> : null}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={v.bills_included as boolean} onChange={(e) => set("bills_included", e.target.checked)} className="size-4 accent-[var(--brand)]" />
            Gastos de suministros incluidos en la renta
          </label>
          {text("bills_note", "Detalle de los gastos (opcional)", { hint: "Por ejemplo: luz y gas a partes iguales entre los compañeros." })}
        </fieldset>
        {seasonal ? (
          <fieldset className="space-y-4">
            <legend className="text-lg font-semibold">Causa del contrato temporal</legend>
            <SelectField
              id="seasonal_cause"
              label="Causa"
              options={SEASONAL_CAUSES.map((c) => ({ value: c, label: SEASONAL_CAUSE_LABELS[c] }))}
              placeholder="Elige la causa"
              value={v.seasonal_cause as string}
              onChange={(e) => set("seasonal_cause", e.target.value)}
              error={errors.seasonal_cause}
            />
            {errors.seasonal_cause === NO_CAUSE_MESSAGE ? (
              <button type="button" className="text-sm font-semibold text-brand underline" onClick={() => setRegime("habitual")}>
                Hacerlo como vivienda habitual
              </button>
            ) : null}
            {v.seasonal_cause === "other"
              ? text("seasonal_reason", "Cuál es la causa", { hint: "En pocas palabras: sale en el Anexo I del contrato. Sin datos de salud." })
              : null}
            <p className="text-sm text-muted">
              El Anexo I del contrato dice solo la causa y la ciudad, y que se acredita con un justificante que te entrega el inquilino.
              Pídeselo: basta con un justificante de citas o de asistencia, sin diagnóstico. No lo subas a Hommie.
            </p>
            <div className="space-y-1">
              <label className="flex items-start gap-2 text-sm font-medium">
                <input
                  id="causeProof"
                  type="checkbox"
                  checked={causeProofChecked}
                  onChange={(e) => {
                    setResult(null);
                    setCauseProofChecked(e.target.checked);
                  }}
                  className="mt-0.5 size-4 accent-[var(--brand)]"
                  aria-invalid={errors.causeProof ? true : undefined}
                  aria-describedby={errors.causeProof ? "causeProof-error" : undefined}
                />
                {CAUSE_PROOF_LABEL}
              </label>
              {errors.causeProof ? (
                <p id="causeProof-error" role="alert" className="text-sm text-red-700">
                  {errors.causeProof}
                </p>
              ) : null}
            </div>
          </fieldset>
        ) : null}
        <fieldset className="space-y-4">
          <legend className="text-lg font-semibold">Normas y cláusulas</legend>
          <TextAreaField id="house_rules" label="Normas de convivencia" rows={3} maxLength={2000} value={v.house_rules as string} onChange={(e) => set("house_rules", e.target.value)} error={errors.house_rules} />
          <TextAreaField
            id="extra_clauses"
            label="Cláusulas adicionales (opcional)"
            rows={4}
            maxLength={3000}
            value={v.extra_clauses as string}
            onChange={(e) => set("extra_clauses", e.target.value)}
            error={errors.extra_clauses}
            hint={`Solo lo que hayáis acordado. No pueden ir contra la ley ni contra los derechos del inquilino. ${FREE_CLAUSE_HINT} ${PRIVATE_TEXT_HINT}`}
          />
        </fieldset>

        {feeLabel ? (
          <fieldset className="space-y-2 rounded-2xl border border-border bg-surface p-4">
            <legend className="text-sm font-bold">Tarifa de Hommie: {feeLabel} (IVA incluido), se cobra el día de entrada</legend>
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" checked={feeConsent} onChange={(e) => setFeeConsent(e.target.checked)} className="mt-0.5 size-5 accent-[var(--brand)]" />
              <span>{CONTRACT_CONSENT_LABEL}</span>
            </label>
          </fieldset>
        ) : null}
        {result?.message ? (
          <p role={result.ok ? "status" : "alert"} className={"text-sm " + (result.ok ? "text-emerald-800" : "text-red-700")}>
            {result.message}
          </p>
        ) : null}
        {blockers.length ? (
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted" data-testid="send-blockers">
            {blockers.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        ) : null}
        <div className="flex flex-wrap gap-3">
          <button type="button" className={buttonClass} disabled={pending || !canSend} onClick={() => {
              if (
                window.confirm(
                  "¿Enviar el contrato para firmar?\n\nEl texto quedará cerrado tal como está en la vista previa: si luego hay que cambiar algo, habrá que cancelarlo y preparar otro." +
                    (lateNotice ? `\n\nOJO: ${lateNotice.title}. ${lateNotice.text}` : ""),
                )
              ) {
                run(() => sendContract(contractId, sendPayload()), true);
              }
            }}
          >
            {pending ? "Enviando…" : feeLabel ? "Enviar para firmar (con obligación de pago)" : "Enviar para firmar"}
          </button>
          <button
            type="button"
            className="rounded-full border border-border px-5 py-3 font-semibold hover:border-brand"
            disabled={pending}
            onClick={() => run(() => saveContractDraft(contractId, payload()))}
          >
            Guardar borrador
          </button>
          <button
            type="button"
            className="rounded-full px-3 py-3 text-sm font-semibold text-red-700 underline"
            disabled={pending}
            onClick={() => {
              if (window.confirm("¿Descartar este borrador?")) run(() => cancelContract(contractId), true);
            }}
          >
            Descartar
          </button>
        </div>
        <p className="text-xs text-muted">
          Al enviarlo, el texto queda cerrado: si luego hay que cambiar algo, se cancela y se prepara otro.
        </p>
      </form>

      <section aria-label="Vista previa" className="space-y-2 lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto">
        <h2 className="text-sm font-semibold text-muted">Vista previa</h2>
        {preview ? <ContractText text={preview} printable={false} /> : <p className="text-sm text-muted">Completa los datos para ver el contrato.</p>}
      </section>
    </div>
  );
}
