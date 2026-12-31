"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { answerSubstitute, requestSubstitute, type ContractResult } from "@/app/contratos/actions";
import { TextField } from "@/components/ui/field";
import { buttonClass } from "@/components/ui/submit-button";

/** «Proponer sustituto» (quien alquila) y la respuesta del casero. */
export function SubstituteBox({
  contractId,
  isLandlord,
  request,
  listingPath,
}: {
  contractId: string;
  isLandlord: boolean;
  request: { leave_on: string; note: string; status: string } | null;
  listingPath: string | null;
}) {
  const router = useRouter();
  const [leaveOn, setLeaveOn] = useState("");
  const [note, setNote] = useState("");
  const [result, setResult] = useState<ContractResult | null>(null);
  const [pending, startTransition] = useTransition();
  const run = (fn: () => Promise<ContractResult>) =>
    startTransition(async () => {
      const r = await fn();
      setResult(r);
      if (r.ok) router.refresh();
    });
  const day = request ? new Date(`${request.leave_on}T12:00:00Z`).toLocaleDateString("es-ES", { dateStyle: "long", timeZone: "UTC" }) : "";

  return (
    <section aria-label="Sustituto" className="space-y-3 rounded-3xl border border-border p-5 text-sm print:hidden">
      <h2 className="font-bold">¿Alguien se va antes de tiempo?</h2>
      {request ? (
        <>
          <p>
            {isLandlord ? "Tu inquilino quiere irse" : "Propusiste irte"} el {day}.{request.note ? ` «${request.note}»` : ""}
          </p>
          {request.status === "pending" ? (
            isLandlord ? (
              <div className="flex flex-wrap gap-3">
                <button type="button" className="rounded-full bg-brand px-4 py-2 font-bold text-brand-foreground" disabled={pending} onClick={() => run(() => answerSubstitute(contractId, true))}>
                  Buscar sustituto
                </button>
                <button type="button" className="font-semibold text-red-700 underline" disabled={pending} onClick={() => run(() => answerSubstitute(contractId, false))}>
                  No, por ahora
                </button>
              </div>
            ) : (
              <p role="status" className="font-semibold">Pendiente de que responda tu casero.</p>
            )
          ) : (
            <p role="status" className="font-semibold">
              {request.status === "accepted" ? "Se busca sustituto: el anuncio vuelve a estar publicado." : "No se busca sustituto por ahora."}
            </p>
          )}
          {request.status === "accepted" && listingPath ? (
            <Link href={listingPath} className="font-semibold text-brand underline">
              Ver el anuncio para compartirlo
            </Link>
          ) : null}
        </>
      ) : (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => requestSubstitute(contractId, leaveOn, note));
          }}
        >
          <p className="text-muted">Propón a tu casero que busque sustituto. Tu contrato no cambia hasta que lo acordéis por escrito.</p>
          <TextField id="leave_on" label="Me iría el" type="date" value={leaveOn} onChange={(e) => setLeaveOn(e.target.value)} required />
          <TextField id="substitute_note" label="Mensaje (opcional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
          <button type="submit" className={buttonClass} disabled={pending}>
            Proponer sustituto
          </button>
        </form>
      )}
      {result?.message ? (
        <p role={result.ok ? "status" : "alert"} className={result.ok ? "text-emerald-800" : "text-red-700"}>
          {result.message}
        </p>
      ) : null}
    </section>
  );
}
