"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { savePartyDetails, type ContractResult } from "@/app/contratos/actions";
import { inputClass, TextField } from "@/components/ui/field";
import { buttonClass } from "@/components/ui/submit-button";
import { ID_TYPE_LABELS, ID_TYPES, PARTY_DETAILS_HINT, type PartyDetails } from "@/lib/contracts/parties";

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
      <div className="space-y-1">
        <label htmlFor={`${prefix}id_type`} className="block text-sm font-medium">
          Documento
        </label>
        <select id={`${prefix}id_type`} className={inputClass} value={values.id_type ?? "dni_nie"} onChange={(e) => onChange("id_type", e.target.value)}>
          {ID_TYPES.map((t) => (
            <option key={t} value={t}>
              {ID_TYPE_LABELS[t]}
            </option>
          ))}
        </select>
      </div>
      <TextField
        id={`${prefix}id_number`}
        label={values.id_type === "passport" ? "Número de pasaporte" : "DNI o NIE"}
        value={values.id_number}
        onChange={(e) => onChange("id_number", e.target.value)}
        error={errors[`${prefix}id_number`]}
        autoComplete="off"
        maxLength={25}
        hint={values.id_type === "passport" ? "Tal como aparece en el pasaporte." : "Por ejemplo: 12345678Z o X1234567L."}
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
