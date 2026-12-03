import { isGalicia } from "@/lib/contracts/availability";
import { isRoomKind, isSeasonalKind } from "@/lib/contracts/schema";

/**
 * Guía ORIENTATIVA de la fianza. Solo tiene dos versiones: Galicia y «resto de
 * España». No hay datos por comunidad autónoma: fuera de Galicia el texto es
 * genérico y manda a consultar el organismo de vivienda de la comunidad.
 * PENDIENTE DE REVISIÓN DEL ABOGADO.
 *
 * RDL 29/2026 (bloque 1): fianza de una mensualidad; garantía adicional aparte
 * (como mucho 1 mensualidad en temporal y 2 en habitual), que nunca se llama
 * fianza; no se puede exigir seguro de impago al inquilino; y avisos sobre el
 * depósito en el IGVS según el tipo de contrato. Hommie NUNCA calcula ni
 * muestra el importe a depositar en un contrato temporal ni de habitación, y no
 * tramita el depósito en nombre del casero.
 *
 * Lo que figura en la norma gallega (Decreto 42/2011, IGVS): el depósito se
 * hace en el Instituto Galego da Vivenda e Solo (IGVS), es gratuito y no
 * devenga intereses, y el arrendador debe entregar al inquilino copia del
 * justificante en el plazo de un mes.
 *
 * Bloque 3 (respuestas preliminares del abogado): el aviso general del IGVS
 * dice cuatro cosas: la obligación es del arrendador, el plazo es de un mes
 * desde el contrato, el enlace al trámite y que Hommie no lo hace por nadie.
 */
export type DepositGuideVersion = "galicia" | "other";

export type DepositNotice = { text: string; url?: string };

export type DepositGuide = {
  version: DepositGuideVersion;
  title: string;
  /** Párrafos de información. */
  paragraphs: string[];
  /** Avisos sobre el depósito en el IGVS según el tipo de contrato (solo informativos). */
  notices: DepositNotice[];
  /** Cosas que NO están confirmadas, dichas con claridad. */
  unconfirmed: string[];
  /** ¿Se puede enseñar el importe de la fianza junto al título? Nunca en temporal ni en habitaciones. */
  showAmount: boolean;
  /** Siempre presente. */
  notice: string;
  law?: string;
  url?: string;
};

export const DEPOSIT_NOTICE =
  "Información orientativa y pendiente de revisión legal: consulta el organismo de vivienda (en Galicia, el IGVS) antes de hacer el trámite.";

/**
 * Trámite de depósito de fianzas del IGVS. No hemos podido verificar una URL
 * directa del trámite en la sede electrónica de la Xunta: si cambia o se
 * encuentra la buena, se cambia aquí y vale para toda la app.
 */
export const IGVS_DEPOSIT_URL = "https://igvs.xunta.gal/es/deposito-de-fianzas";

/** Aviso general del IGVS (todos los contratos de Galicia). Lleva el enlace al trámite. */
export const IGVS_GENERAL_NOTICE =
  "Depositar la fianza en el IGVS es obligación de la parte arrendadora, en el plazo de un mes desde la firma del contrato. Hommie no hace este trámite por ti.";
export const IGVS_SEASONAL_NOTICE =
  "En contratos temporales el importe a depositar puede no coincidir con la fianza del contrato. Confírmalo con el IGVS antes de ingresar.";
export const IGVS_ROOM_NOTICE =
  "Te recomendamos depositar la fianza en el IGVS. La norma ha cambiado y no está claro si es obligatorio para habitaciones. Puede que la sede aún no tenga opción para habitaciones; si lo intentas y no puedes, guarda captura o justificante del intento.";
export const IGVS_FLAT_HABITUAL_NOTICE = "Piso entero en vivienda habitual: se deposita en el IGVS una mensualidad de fianza.";

/** Lo que dice el RDL 29/2026 sobre fianza, garantía adicional y seguro de impago (las dos versiones). */
export const DEPOSIT_RULES = [
  "La fianza es de una mensualidad de renta.",
  "Aparte, se puede pactar una garantía adicional, que no es fianza: como mucho una mensualidad en vivienda temporal y dos en vivienda habitual.",
  "No se puede exigir al inquilino un seguro de impago.",
];

/** Avisos del IGVS para un contrato de Galicia (solo informativos: no impiden firmar). */
export function igvsNotices(kind: string): DepositNotice[] {
  const notices: DepositNotice[] = [{ text: IGVS_GENERAL_NOTICE, url: IGVS_DEPOSIT_URL }];
  if (isSeasonalKind(kind)) notices.push({ text: IGVS_SEASONAL_NOTICE });
  if (isRoomKind(kind)) notices.push({ text: IGVS_ROOM_NOTICE });
  if (kind === "flat_habitual") notices.push({ text: IGVS_FLAT_HABITUAL_NOTICE });
  return notices;
}

/** Versión de la guía que corresponde a la provincia del anuncio y al tipo de contrato. */
export function depositGuideFor(province: string | null | undefined, kind: string): DepositGuide {
  const showAmount = kind === "flat_habitual";
  if (isGalicia(province)) {
    return {
      version: "galicia",
      title: "Fianza en Galicia",
      paragraphs: [
        ...DEPOSIT_RULES,
        "En Galicia, la fianza se deposita en el Instituto Galego da Vivenda e Solo (IGVS). El depósito es gratuito y no genera intereses.",
        "La parte arrendadora debe entregar a la parte arrendataria una copia del justificante del depósito en el plazo de un mes.",
      ],
      notices: igvsNotices(kind),
      unconfirmed: [],
      showAmount,
      notice: DEPOSIT_NOTICE,
      law: "Decreto 42/2011 (Xunta de Galicia)",
      url: IGVS_DEPOSIT_URL,
    };
  }
  return {
    version: "other",
    title: "Fianza fuera de Galicia",
    paragraphs: [
      ...DEPOSIT_RULES,
      "La fianza se deposita en el organismo de vivienda de tu comunidad autónoma. En algunas comunidades no es obligatorio depositarla. Consúltalo allí: no tenemos datos por comunidad.",
    ],
    notices: [],
    unconfirmed: [],
    showAmount,
    notice: DEPOSIT_NOTICE,
  };
}

/** Plazo de devolución al terminar el contrato (art. 36.4 LAU). */
export const DEPOSIT_RETURN_TEXT =
  "Al terminar, se devuelve en el plazo de un mes desde la entrega de llaves. Si se retrasa, genera el interés legal (art. 36.4 LAU).";
