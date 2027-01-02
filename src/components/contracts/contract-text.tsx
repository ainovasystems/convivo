import { textToBlocks } from "@/lib/contracts/templates";

// Firmado, en el móvil el texto eran quince pantallas antes de llegar al inventario y la fianza:
// se desplaza dentro de su caja. Solo en pantalla; al imprimir sale entero.
const SCROLL_ON_SMALL_SCREENS =
  "[@media_screen_and_(max-width:1023px)]:max-h-[60vh] [@media_screen_and_(max-width:1023px)]:overflow-y-auto ";

/** Muestra el texto de un contrato: las líneas en mayúsculas son títulos de sección. */
export function ContractText({ text, printable }: { text: string; printable: boolean }) {
  const blocks = textToBlocks(text);
  return (
    <>
      {printable ? null : (
        <p className="hidden print:block">El contrato se puede imprimir cuando lo hayan firmado las dos partes.</p>
      )}
      <article
        aria-label="Texto del contrato"
        tabIndex={printable ? 0 : undefined}
        className={(printable ? SCROLL_ON_SMALL_SCREENS : "select-none print:hidden ") + "space-y-3 rounded-3xl border border-border bg-background p-5 text-[15px] leading-relaxed shadow-[var(--shadow-card)] sm:p-8 print:border-0 print:p-0 print:shadow-none"}>
      {blocks.map((b, i) =>
        i === 0 ? (
          <h2 key={i} className="text-center text-lg font-extrabold">
            {b}
          </h2>
        ) : b === b.toUpperCase() && b.length < 120 ? (
          <h3 key={i} className="pt-3 text-sm font-bold tracking-wide text-brand">
            {b}
          </h3>
        ) : (
          <p key={i} className="whitespace-pre-line">
            {b}
          </p>
        ),
      )}
    </article>
    </>
  );
}
