"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { addCoTenant, removeCoTenant, saveCoTenantDetails, type ContractResult } from "@/app/contratos/actions";
import { PartyDetailsFields } from "@/components/contracts/contract-parties";
import { inputClass, TextField } from "@/components/ui/field";
import { buttonClass } from "@/components/ui/submit-button";
import { PARTY_DETAILS_HINT, type PartyDetails } from "@/lib/contracts/parties";

function useAction() {
  const router = useRouter();
  const [result, setResult] = useState<ContractResult | null>(null);
  const [pending, startTransition] = useTransition();
  const run = (fn: () => Promise<ContractResult>) =>
    startTransition(async () => {
      const r = await fn();
      setResult(r);
      if (r.ok) router.refresh();
    });
  const message = result?.message ? (
    <p role={result.ok ? "status" : "alert"} className={"text-sm " + (result.ok ? "text-emerald-800" : "text-red-700")}>
      {result.message}
    </p>
  ) : null;
  return { run, pending, message, result };
}

/** Piso entero: el casero añade a los demás inquilinos (personas a las que aceptó en este anuncio). */
export function CoTenantsManager({
  contractId,
  coTenants,
  candidates,
}: {
  contractId: string;
  coTenants: { userId: string; displayName: string; ready: boolean }[];
  candidates: { interestId: string; name: string }[];
}) {
  const [picked, setPicked] = useState("");
  const { run, pending, message } = useAction();
  return (
    <section aria-labelledby="mas-inquilinos" className="max-w-2xl space-y-3 rounded-3xl border border-border p-5 text-sm">
      <h2 id="mas-inquilinos" className="text-lg font-bold">
        ¿Alquiláis a varias personas?
      </h2>
      <p className="text-muted">
        Añade aquí al resto de inquilinos: cada uno escribe sus datos y firma. Solo aparecen quienes te escribieron por este anuncio y has aceptado.
      </p>
      {coTenants.length ? (
        <ul className="space-y-2">
          {coTenants.map((k) => (
            <li key={k.userId} className="flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong>{k.displayName}</strong> · {k.ready ? "datos completos" : "faltan sus datos"}
              </span>
              <button type="button" className="font-semibold text-red-700 underline" disabled={pending} onClick={() => run(() => removeCoTenant(contractId, k.userId))}>
                Quitar
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {candidates.length ? (
        <div className="flex flex-wrap items-end gap-2">
          <label className="block space-y-1 font-semibold">
            Persona
            <select className={inputClass} value={picked} onChange={(e) => setPicked(e.target.value)}>
              <option value="">Elige…</option>
              {candidates.map((c) => (
                <option key={c.interestId} value={c.interestId}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="rounded-full border border-brand px-4 py-2.5 font-bold text-brand" disabled={pending || !picked} onClick={() => run(() => addCoTenant(contractId, picked))}>
            Añadir inquilino
          </button>
        </div>
      ) : null}
      {message}
    </section>
  );
}

/** Cada inquilino adicional escribe su nombre y sus datos mientras el contrato es un borrador. */
export function CoTenantDetailsForm({ contractId, initialName, initial }: { contractId: string; initialName: string; initial: PartyDetails }) {
  const [name, setName] = useState(initialName);
  const [values, setValues] = useState(initial);
  const { run, pending, message, result } = useAction();
  return (
    <form
      className="space-y-4 rounded-3xl border border-border p-5"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveCoTenantDetails(contractId, name, values));
      }}
    >
      <h2 className="text-lg font-bold">Tus datos para el contrato</h2>
      <p className="text-sm text-muted">{PARTY_DETAILS_HINT}</p>
      <TextField id="full_name" label="Nombre y apellidos" value={name} onChange={(e) => setName(e.target.value)} error={result?.errors?.full_name} autoComplete="name" maxLength={120} />
      <PartyDetailsFields values={values} onChange={(key, value) => setValues((old) => ({ ...old, [key]: value }))} errors={result?.errors ?? {}} />
      <button type="submit" className={buttonClass} disabled={pending}>
        {pending ? "Guardando…" : "Guardar mis datos"}
      </button>
      {message}
    </form>
  );
}
