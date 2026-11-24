/**
 * Estancias y contratos con fechas pasadas (auditoría 4B, dudas 2 y 3) y
 * estancias que ya llegaron a su fecha de fin (menor 18).
 *
 * Funciones puras: la base de datos es la que decide (`stays.registered_late`,
 * `private.review_window_opens_at`); esto solo sirve para avisar en pantalla.
 * Las fechas son AAAA-MM-DD y «hoy» es el día en España (`madridToday()`).
 */

/** Etiqueta de las reseñas (y de la estancia) registradas con fechas pasadas. */
export const REGISTERED_LATE_LABEL = "Registrada a posteriori";
/** Días que tardan en abrirse las reseñas desde que queda registrada. */
export const LATE_REVIEW_DAYS = 7;
export const REGISTERED_LATE_HINT = `Se registró cuando su fecha de inicio ya había pasado. Sus reseñas se abren ${LATE_REVIEW_DAYS} días después del registro.`;

/** `started`: ya ha empezado. `finished`: todo el periodo ya pasó. */
export type PastDates = "none" | "started" | "finished";

export function pastDates(start: string | null | undefined, end: string | null | undefined, today: string): PastDates {
  if (!start || !/^\d{4}-\d{2}-\d{2}$/.test(start) || start >= today) return "none";
  return end && /^\d{4}-\d{2}-\d{2}$/.test(end) && end < today ? "finished" : "started";
}

const consequence = (what: "stay" | "contract") =>
  `${what === "contract" ? "La estancia que confirma quedará" : "Quedará"} marcada como «${REGISTERED_LATE_LABEL}»: las reseñas se abrirán ${LATE_REVIEW_DAYS} días después de que quede confirmada (no el mismo día) y llevarán esa etiqueta.`;

/** Aviso al proponer o confirmar una estancia, o al enviar o firmar un contrato. `null` si las fechas no son pasadas. */
export function pastDatesNotice(what: "stay" | "contract", level: PastDates): { strong: boolean; title: string; text: string } | null {
  if (level === "none") return null;
  const subject = what === "stay" ? "Esta estancia" : "Este contrato";
  if (level === "finished") {
    return {
      strong: true,
      title: `${subject} tiene todas las fechas en el pasado`,
      text: `Vas a dejar constancia de un periodo que ya ha terminado. Hazlo solo si de verdad ocurrió así. ${consequence(what)}`,
    };
  }
  return { strong: false, title: `${subject} empieza en una fecha que ya ha pasado`, text: consequence(what) };
}

type StayDates = { status: string; end_date: string | null };

/** Sigue «activa», pero su fecha de fin ya pasó: hay que cerrarla (no se cierra sola). */
export function isStayOverdue(stay: StayDates, today: string): boolean {
  return stay.status === "active" && Boolean(stay.end_date) && stay.end_date! < today;
}

export const STAY_OVERDUE_LABEL = "Terminó · sin cerrar";
