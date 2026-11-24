"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useState, useTransition } from "react";

import { blockFromChat, reportFromChat } from "@/app/mensajes/actions";
import { SelectField, TextAreaField } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { SubmitButton } from "@/components/ui/submit-button";
import { BLOCK_CONFIRM_TEXT, CHAT_REPORT_REASONS } from "@/lib/conversations/schema";
import { initialFormState } from "@/lib/forms";

/**
 * «Denunciar» y «Bloquear» de una conversación (auditoría 4B, menor 17).
 * Denunciar envía la denuncia interna de siempre a moderación. Bloquear es
 * unilateral y silencioso: a la otra persona no se le avisa.
 */
export function SafetyActions({ interestId, otherName, blockedByMe }: { interestId: string; otherName: string; blockedByMe: boolean }) {
  const router = useRouter();
  const [report, reportAction] = useActionState(reportFromChat, initialFormState);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const block = () => {
    if (!window.confirm(BLOCK_CONFIRM_TEXT)) return;
    setError(null);
    start(async () => {
      const r = await blockFromChat(interestId);
      if (r.status === "error") setError(r.message ?? "No se ha podido bloquear.");
      else router.refresh();
    });
  };

  return (
    <section aria-label="Denunciar o bloquear" className="space-y-3 border-t border-border pt-4 text-sm">
      {blockedByMe ? (
        <p role="status" data-testid="blocked-by-me" className="rounded-xl bg-surface px-3 py-2">
          Has bloqueado a {otherName}: no puede escribirte ni mostrar interés en tus anuncios. No se le ha avisado. Puedes deshacerlo en{" "}
          <Link href="/cuenta#bloqueos" className="font-semibold text-brand underline">
            Mi cuenta
          </Link>
          .
        </p>
      ) : null}
      <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
        {report.status === "success" ? (
          <FormAlert state={report} />
        ) : (
          <details className="min-w-0 flex-1 basis-64">
            <summary className="cursor-pointer text-muted underline">Denunciar</summary>
            <form action={reportAction} className="mt-3 space-y-3">
              <input type="hidden" name="interestId" value={interestId} />
              <FormAlert state={report} />
              <SelectField
                id="chat-report-reason"
                name="reason"
                label="Motivo"
                placeholder="Elige un motivo"
                defaultValue={report.values?.reason}
                options={Object.entries(CHAT_REPORT_REASONS).map(([value, label]) => ({ value, label }))}
                error={report.errors?.reason}
              />
              <TextAreaField
                id="chat-report-details"
                name="details"
                label="¿Qué ha pasado?"
                rows={3}
                maxLength={800}
                defaultValue={report.values?.details}
                hint={`Lo revisa una persona del equipo, que no lee tus conversaciones: cuenta aquí lo necesario. A ${otherName} no se le avisa de tu denuncia.`}
                error={report.errors?.details}
              />
              <SubmitButton pendingText="Enviando…">Enviar denuncia</SubmitButton>
            </form>
          </details>
        )}
        {blockedByMe ? null : (
          <button type="button" onClick={block} disabled={pending} className="text-muted underline disabled:opacity-50">
            {pending ? "Bloqueando…" : "Bloquear"}
          </button>
        )}
      </div>
      {error ? (
        <p role="alert" className="text-red-700 dark:text-red-400">
          {error}
        </p>
      ) : null}
    </section>
  );
}
