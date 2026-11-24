import type { pastDatesNotice } from "@/lib/stays/past-dates";

/** Aviso de fechas pasadas (auditoría 4B): más fuerte, en rojo, si todo el periodo ya pasó. */
export function PastDatesNotice({ notice }: { notice: NonNullable<ReturnType<typeof pastDatesNotice>> }) {
  return (
    <div
      role="note"
      data-testid="past-dates-notice"
      data-strong={notice.strong ? "true" : "false"}
      className={
        "rounded-xl border px-3 py-2 text-sm print:hidden " +
        (notice.strong ? "border-2 border-red-300 bg-red-50 text-red-950" : "border-amber-300 bg-amber-50 text-amber-900")
      }
    >
      <p className="font-bold">{notice.title}</p>
      <p className="mt-1">{notice.text}</p>
    </div>
  );
}
