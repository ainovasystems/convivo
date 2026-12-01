"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { savePartyDetails, uploadContractAnnex, type ContractResult } from "@/app/contratos/actions";
import { inputClass, TextField } from "@/components/ui/field";
import { buttonClass } from "@/components/ui/submit-button";
import { PARTY_DETAILS_HINT, type PartyDetails } from "@/lib/contracts/parties";
import { prepareReceipt } from "@/lib/contracts/receipt-upload";
import { PHOTO_ACCEPT } from "@/lib/images/compress";

function Message({ result }: { result: ContractResult | null }) {
  if (!result?.message) return null;
  return (
    <p role={result.ok ? "status" : "alert"} className={"text-sm " + (result.ok ? "text-emerald-800" : "text-red-700")}>
      {result.message}
    </p>
  );
}

/** Campos de DNI/NIE, domicilio y email. Los usan el editor del casero y el formulario del inquilino. */
export function PartyDetailsFields({
  values,
  onChange,
  errors,
  prefix = "",
}: {
  values: PartyDetails;
  onChange: (key: keyof PartyDetails, value: string) => void;
  errors: Record<string, string | undefined>;
  prefix?: string;
}) {
  return (
    <>
      <TextField
        id={`${prefix}id_number`}
        label="DNI o NIE"
        value={values.id_number}
        onChange={(e) => onChange("id_number", e.target.value)}
        error={errors[`${prefix}id_number`]}
        autoComplete="off"
        maxLength={15}
        hint="Por ejemplo: 12345678Z o X1234567L."
      />
      <TextField
        id={`${prefix}address`}
        label="Domicilio a efectos de notificaciones"
        value={values.address}
        onChange={(e) => onChange("address", e.target.value)}
        error={errors[`${prefix}address`]}
        autoComplete="street-address"
        maxLength={300}
        hint="Calle, número, piso, código postal y localidad."
      />
      <TextField
        id={`${prefix}email`}
        label="Email para notificaciones"
        type="email"
        value={values.email}
        onChange={(e) => onChange("email", e.target.value)}
        error={errors[`${prefix}email`]}
        autoComplete="email"
        maxLength={254}
      />
    </>
  );
}

/** La parte arrendataria completa sus datos mientras el casero prepara el borrador. */
export function PartyDetailsForm({ contractId, initial }: { contractId: string; initial: PartyDetails }) {
  const router = useRouter();
  const [values, setValues] = useState<PartyDetails>(initial);
  const [result, setResult] = useState<ContractResult | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <form
      className="space-y-4 rounded-3xl border border-border p-5"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const r = await savePartyDetails(contractId, values);
          setResult(r);
          if (r.ok) router.refresh();
        });
      }}
    >
      <h2 className="text-lg font-bold">Tus datos para el contrato</h2>
      <p className="text-sm text-muted">{PARTY_DETAILS_HINT}</p>
      <PartyDetailsFields
        values={values}
        onChange={(key, value) => {
          setResult(null);
          setValues((old) => ({ ...old, [key]: value }));
        }}
        errors={result?.errors ?? {}}
      />
      <button type="submit" className={buttonClass} disabled={pending}>
        {pending ? "Guardando…" : "Guardar mis datos"}
      </button>
      <Message result={result} />
    </form>
  );
}

const uploadedOn = new Intl.DateTimeFormat("es-ES", { dateStyle: "long", timeZone: "Europe/Madrid" });

/** Documento que acredita la causa del contrato temporal (Anexo I). Privado: solo lo ven las dos partes. */
export function AnnexUpload({
  contractId,
  annex,
  canEdit,
}: {
  contractId: string;
  annex: { url: string | null; uploaded_at: string } | null;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ContractResult | null>(null);
  const [busy, setBusy] = useState(false);
  const fileError = error ?? result?.errors?.annex;

  return (
    <div className="space-y-2" data-testid="contract-annex">
      <p className="text-sm font-semibold">Documento que acredita la causa (Anexo I)</p>
      {annex ? (
        <p className="text-sm">
          Adjuntado el {uploadedOn.format(new Date(annex.uploaded_at))}.{" "}
          {annex.url ? (
            <a href={annex.url} target="_blank" rel="noreferrer" className="font-semibold text-brand underline">
              Ver el documento
            </a>
          ) : null}
        </p>
      ) : (
        <p className="text-sm text-muted">Todavía no hay documento: sin él no se puede enviar un contrato temporal.</p>
      )}
      {canEdit ? (
        <form
          className="space-y-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const data = new FormData(form);
            const file = data.get("annex");
            if (!(file instanceof File) || file.size === 0) return setError("Elige el documento");
            setBusy(true);
            const prepared = await prepareReceipt(file);
            if ("error" in prepared) {
              setBusy(false);
              return setError(prepared.error);
            }
            data.set("annex", prepared.file);
            setError(null);
            const r = await uploadContractAnnex(contractId, data);
            setBusy(false);
            setResult(r);
            if (r.ok) {
              form.reset();
              router.refresh();
            }
          }}
        >
          <label htmlFor="annex" className="sr-only">
            Elegir el documento
          </label>
          <input
            id="annex"
            name="annex"
            type="file"
            accept={`application/pdf,${PHOTO_ACCEPT}`}
            className={inputClass}
            aria-invalid={fileError ? true : undefined}
            aria-describedby={fileError ? "annex-error" : "annex-hint"}
            onChange={() => {
              setError(null);
              setResult(null);
            }}
          />
          {fileError ? (
            <p id="annex-error" role="alert" className="text-sm text-red-700">
              {fileError}
            </p>
          ) : (
            <p id="annex-hint" className="text-sm text-muted">
              Matrícula, contrato de trabajo, informe médico, licencia de obras… Una foto (la reducimos) o un PDF de hasta 2,5 MB. Solo lo
              veis las dos partes.
            </p>
          )}
          <button type="submit" className="rounded-full border border-border px-5 py-2.5 text-sm font-semibold hover:border-brand" disabled={busy}>
            {busy ? "Subiendo…" : annex ? "Cambiar el documento" : "Adjuntar el documento"}
          </button>
          {result && !result.errors ? <Message result={result} /> : null}
        </form>
      ) : null}
    </div>
  );
}
