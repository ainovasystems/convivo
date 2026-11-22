"use client";

import { useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";

import { createDraft } from "@/app/publicar/actions";
import { KIND_DESCRIPTIONS, KIND_LABELS, LISTING_KINDS } from "@/lib/listings/options";

function KindButtons({ onIdle }: { onIdle: () => void }) {
  const { pending } = useFormStatus();
  // Si el envío termina sin salir de la página (p. ej. un error), se puede volver a intentar.
  useEffect(() => {
    if (!pending) onIdle();
  }, [pending, onIdle]);
  return (
    <>
      {LISTING_KINDS.map((kind) => (
        <button
          key={kind}
          type="submit"
          name="kind"
          value={kind}
          disabled={pending}
          aria-disabled={pending}
          className="block w-full rounded-2xl border border-border bg-background p-4 text-left hover:border-brand focus-visible:outline-2 disabled:opacity-60"
        >
          <span className="block font-semibold">{KIND_LABELS[kind]}</span>
          <span className="block text-sm text-muted">{KIND_DESCRIPTIONS[kind]}</span>
        </button>
      ))}
      {pending ? (
        <p role="status" className="text-sm text-muted">
          Creando el borrador…
        </p>
      ) : null}
    </>
  );
}

/**
 * Paso 1 de «Publicar»: elegir el tipo crea el borrador. Un doble clic no crea
 * dos (auditoría, menor 8): el segundo envío se descarta en el acto y los
 * botones se desactivan mientras se crea. Sin JavaScript sigue funcionando.
 */
export function KindPicker() {
  const sent = useRef(false);
  const reset = useRef(() => {
    sent.current = false;
  }).current;
  return (
    <form
      action={createDraft}
      onSubmit={(e) => {
        if (sent.current) e.preventDefault();
        sent.current = true;
      }}
    >
      <fieldset className="space-y-3">
        <legend className="sr-only">Tipo de anuncio</legend>
        <KindButtons onIdle={reset} />
      </fieldset>
    </form>
  );
}
