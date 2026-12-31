"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { cancelContract } from "@/app/contratos/actions";
import { answerNoEntry, answerPilotFee, reportNoEntry, withdrawPlan, type BillingResult } from "@/app/cuenta/billing-actions";

/** Botones de la tarifa de un contrato (quien arrienda) y de «no llegué a entrar» (la otra parte). */
export function ContractFeeActions({
  contractId,
  askPilot,
  canReportNoEntry,
  askNoEntry,
  canWithdraw,
}: {
  contractId: string;
  askPilot?: boolean;
  canReportNoEntry?: boolean;
  askNoEntry?: boolean;
  canWithdraw?: boolean;
}) {
  const router = useRouter();
  const [result, setResult] = useState<BillingResult | null>(null);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<BillingResult>) =>
    start(async () => {
      const r = await fn();
      setResult(r);
      if (r.ok) router.refresh();
    });
  const button = "rounded-full border border-brand px-4 py-2 text-sm font-bold text-brand disabled:opacity-60";

  return (
    <div className="space-y-2">
      {askPilot ? (
        <div className="space-y-2">
          <p className="text-sm font-medium">¿Pagarías este precio por tener el contrato en Hommie?</p>
          <div className="flex gap-2">
            <button type="button" className={button} disabled={pending} onClick={() => run(() => answerPilotFee(contractId, true))}>
              Sí
            </button>
            <button type="button" className={button} disabled={pending} onClick={() => run(() => answerPilotFee(contractId, false))}>
              No
            </button>
          </div>
        </div>
      ) : null}
      {canWithdraw ? (
        <button
          type="button"
          className="text-sm font-semibold text-brand underline"
          disabled={pending}
          onClick={() => {
            if (window.confirm("¿Desistir? Se cancela el contrato y no se cobra nada.")) run(() => cancelContract(contractId));
          }}
        >
          Desistir del contrato aquí
        </button>
      ) : null}
      {canReportNoEntry ? (
        <button
          type="button"
          className="text-sm font-semibold text-brand underline"
          disabled={pending}
          onClick={() => {
            if (window.confirm("¿Avisar de que no llegó a entrar? Solo se quita el cargo si la otra parte lo confirma.")) run(() => reportNoEntry(contractId));
          }}
        >
          No llegó a entrar
        </button>
      ) : null}
      {askNoEntry ? (
        <div className="space-y-2">
          <p className="text-sm font-medium">La otra parte dice que no llegaste a entrar en la vivienda. ¿Es así?</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={button} disabled={pending} onClick={() => run(() => answerNoEntry(contractId, true))}>
              Es verdad, no entré
            </button>
            <button type="button" className={button} disabled={pending} onClick={() => run(() => answerNoEntry(contractId, false))}>
              Sí que entré
            </button>
          </div>
        </div>
      ) : null}
      {result?.message ? (
        <p role={result.ok ? "status" : "alert"} className={"text-sm " + (result.ok ? "text-emerald-800" : "text-red-700")}>
          {result.message}
        </p>
      ) : null}
    </div>
  );
}

/** Desistimiento del Plan Casero (14 días). */
export function WithdrawPlanButton({ planId }: { planId: string }) {
  const router = useRouter();
  const [result, setResult] = useState<BillingResult | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-2">
      <button
        type="button"
        className="text-sm font-semibold text-brand underline"
        disabled={pending}
        onClick={() => {
          if (window.confirm("¿Desistir del Plan Casero? Se cierra ya. Los contratos enviados y sin firmar se cobrarán aparte el día de entrada.")) {
            start(async () => {
              setResult(await withdrawPlan(planId));
              router.refresh();
            });
          }
        }}
      >
        Desistir del contrato aquí
      </button>
      {result?.message ? <p role={result.ok ? "status" : "alert"} className="text-sm">{result.message}</p> : null}
    </div>
  );
}
