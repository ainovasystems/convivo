import { TENSIONED_ZONE_NOTICES } from "@/lib/listings/tensioned-zones";

/** Aviso de zona tensionada (Santiago y A Coruña): solo informa, no calcula ni bloquea. */
export function TensionedZoneNotice({ context }: { context: keyof typeof TENSIONED_ZONE_NOTICES }) {
  return (
    <p
      role="note"
      data-testid="tensioned-zone-notice"
      className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 print:hidden dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100"
    >
      {TENSIONED_ZONE_NOTICES[context]}
    </p>
  );
}
