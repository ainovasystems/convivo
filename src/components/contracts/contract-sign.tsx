"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { cancelContract, requestSignatureCode, signAsCoTenant, signContract, type ContractResult } from "@/app/contratos/actions";
import { TextField } from "@/components/ui/field";
import { buttonClass } from "@/components/ui/submit-button";

export function ContractSign({
  contractId,
  hash,
  expectedName,
  canSign,
  needsCode,
  coTenant = false,
}: {
  contractId: string;
  hash: string;
  expectedName: string;
  canSign: boolean;
  needsCode: boolean;
  /** Inquilino adicional de un piso entero. */
  coTenant?: boolean;
}) {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [accept, setAccept] = useState(false);
  const [code, setCode] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const [result, setResult] = useState<ContractResult | null>(null);
  const [pending, startTransition] = useTransition();
  const run = (fn: () => Promise<ContractResult>) =>
    startTransition(async () => {
      const r = await fn();
      setResult(r);
      if (r.ok) router.refresh();
    });

  return (
    <div className="space-y-4 rounded-3xl border-2 border-brand/30 bg-brand-soft/40 p-5 print:hidden">
      {canSign ? (
        <>
          <h2 className="text-lg font-bold">Firmar el contrato</h2>
          <TextField
            id="fullName"
            label="Escribe tu nombre completo"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            hint={`Tal como aparece en el contrato: ${expectedName}`}
            autoComplete="name"
            error={result?.errors?.fullName}
          />
          {needsCode ? (
            <div className="space-y-2">
              <button
                type="button"
                className="text-sm font-semibold text-brand underline"
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    const r = await requestSignatureCode(contractId);
                    setSent(r.ok ? (r.message ?? null) : null);
                    setResult(r.ok ? null : r);
                  })
                }
              >
                {sent ? "Enviar otro código" : "Enviarme el código por email"}
              </button>
              {sent ? <p role="status" className="text-sm text-muted">{sent}</p> : null}
              <TextField
                id="code"
                label="Código de 6 cifras"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                error={result?.errors?.code}
              />
            </div>
          ) : null}
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} className="mt-1 size-4 accent-[var(--brand)]" />
            He leído el contrato completo y acepto firmarlo. Entiendo que esta firma electrónica me obliga igual que una firma a mano.
          </label>
          <button
            type="button"
            className={buttonClass}
            disabled={pending}
            onClick={() => run(() => (coTenant ? signAsCoTenant : signContract)(contractId, { fullName, hash, accept, code: needsCode ? code : undefined }))}
          >
            {pending ? "Firmando…" : "Firmar"}
          </button>
        </>
      ) : (
        <p role="status" className="font-semibold">
          Ya has firmado. Falta que firme la otra parte.
        </p>
      )}
      {result?.message ? (
        <p role={result.ok ? "status" : "alert"} className={"text-sm " + (result.ok ? "text-emerald-800" : "text-red-700")}>
          {result.message}
        </p>
      ) : null}
      {coTenant ? null : (
        <button
          type="button"
          className="text-sm font-semibold text-red-700 underline"
          disabled={pending}
          onClick={() => {
            if (window.confirm("¿Cancelar este contrato? La otra parte recibirá un aviso.")) run(() => cancelContract(contractId));
          }}
        >
          Cancelar el contrato
        </button>
      )}
    </div>
  );
}
