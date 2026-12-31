"use client";

import { useState } from "react";

/** Copiar el mensaje o abrirlo en WhatsApp. Sin contactos ni envíos desde Hommie. */
export function ShareInvite({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-wrap gap-3">
      <a
        href={`https://wa.me/?text=${encodeURIComponent(text)}`}
        target="_blank"
        rel="noreferrer"
        className="rounded-full bg-brand px-5 py-2.5 font-bold text-brand-foreground hover:bg-brand-strong"
      >
        Enviar por WhatsApp
      </a>
      <button
        type="button"
        className="rounded-full border border-brand px-5 py-2.5 font-bold text-brand"
        onClick={async () => {
          await navigator.clipboard.writeText(text);
          setCopied(true);
        }}
      >
        {copied ? "Copiado" : "Copiar el mensaje"}
      </button>
    </div>
  );
}
