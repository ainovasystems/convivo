"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { saveMoveOut, signMoveOut, type MoveOutResult } from "@/app/contratos/[id]/acta/actions";
import { TextField } from "@/components/ui/field";
import { buttonClass } from "@/components/ui/submit-button";

function useAction() {
  const router = useRouter();
  const [result, setResult] = useState<MoveOutResult | null>(null);
  const [pending, startTransition] = useTransition();
  const run = (fn: () => Promise<MoveOutResult>) =>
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
  return { run, pending, message };
}

export function MoveOutDraft({ contractId, keysOn, state, hasSignatures }: { contractId: string; keysOn: string; state: string; hasSignatures: boolean }) {
  const [date, setDate] = useState(keysOn);
  const [text, setText] = useState(state);
  const { run, pending, message } = useAction();
  return (
    <form
      className="space-y-3 print:hidden"
      onSubmit={(e) => {
        e.preventDefault();
        if (hasSignatures && !window.confirm("Si cambias el acta, se anulan las firmas. ¿Guardar?")) return;
        run(() => saveMoveOut(contractId, { keys_on: date, state: text }));
      }}
    >
      <TextField id="keys_on" label="Fecha de entrega de las llaves" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      <label className="block space-y-1 text-sm font-semibold">
        Estado de la vivienda
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={6}
          maxLength={3000}
          placeholder="Ej.: paredes y muebles sin daños salvo el desgaste normal; la persiana del dormitorio no baja."
          className="block w-full rounded-xl border border-border bg-background px-4 py-3 text-base font-normal"
        />
        <span className="block font-normal text-muted">No pongas teléfonos, IBAN ni datos personales de terceros.</span>
      </label>
      <button type="submit" className={buttonClass} disabled={pending}>
        {pending ? "Guardando…" : "Guardar el acta"}
      </button>
      {message}
    </form>
  );
}

export function MoveOutSign({ contractId, hash, expectedName }: { contractId: string; hash: string; expectedName: string }) {
  const [fullName, setFullName] = useState("");
  const { run, pending, message } = useAction();
  return (
    <form
      className="space-y-3 rounded-3xl border-2 border-brand/30 bg-brand-soft/40 p-5 print:hidden"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => signMoveOut(contractId, { fullName, hash }));
      }}
    >
      <TextField
        id="fullName"
        label="Para firmar, escribe tu nombre completo"
        value={fullName}
        onChange={(e) => setFullName(e.target.value)}
        hint={`Tal como aparece en el contrato: ${expectedName}`}
        autoComplete="name"
      />
      <button type="submit" className={buttonClass} disabled={pending}>
        {pending ? "Firmando…" : "Firmar el acta"}
      </button>
      {message}
    </form>
  );
}
