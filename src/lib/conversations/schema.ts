import { z } from "zod";

export const interestMessageSchema = z.object({
  listingId: z.uuid(),
  message: z
    .string({ error: "Escribe un mensaje" })
    .trim()
    .min(20, { error: "Cuéntale algo más: mínimo 20 caracteres" })
    .max(500, { error: "Máximo 500 caracteres" }),
});

export const chatMessageSchema = z.object({
  interestId: z.uuid(),
  body: z.string().trim().min(1, { error: "Escribe un mensaje" }).max(2000, { error: "Máximo 2000 caracteres" }),
});

const isoDate = z.iso.date({ error: "Fecha no válida" });

export const proposeStaySchema = z
  .object({
    interestId: z.uuid(),
    startDate: isoDate,
    endDate: z.preprocess((v) => (v === "" || v === null ? undefined : v), isoDate.optional()),
  })
  .refine((d) => !d.endDate || d.endDate >= d.startDate, {
    error: "La fecha de fin no puede ser anterior a la de inicio",
    path: ["endDate"],
  });

const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/** Acepta el enlace a un perfil de Hommie (…/perfil/<id>) o el id directamente. */
export const participantSchema = z.object({
  stayId: z.uuid(),
  profile: z
    .string()
    .trim()
    .transform((s) => UUID_RE.exec(s)?.[0]?.toLowerCase() ?? "")
    .pipe(z.uuid({ error: "Pega el enlace al perfil de Hommie de tu compañero/a" })),
});

/**
 * Motivos para denunciar a la otra persona desde el chat (auditoría 4B, menor 17).
 * Son valores del mismo `report_reason` que usan las demás denuncias internas.
 */
export const CHAT_REPORT_REASONS = {
  fraud: "Intento de estafa o me pide dinero por adelantado",
  offensive: "Insultos, acoso o amenazas",
  discrimination: "Discriminación",
  spam: "Spam o publicidad",
  other: "Otro motivo",
} as const;

export const chatReportSchema = z.object({
  interestId: z.uuid(),
  reason: z.enum(Object.keys(CHAT_REPORT_REASONS) as [keyof typeof CHAT_REPORT_REASONS, ...Array<keyof typeof CHAT_REPORT_REASONS>], {
    error: "Elige un motivo",
  }),
  details: z
    .string({ error: "Cuéntanos qué ha pasado" })
    .trim()
    .min(10, { error: "Cuéntanos qué ha pasado (mínimo 10 caracteres)" })
    .max(800, { error: "Máximo 800 caracteres" }),
});

export const CHAT_REPORT_SENT_MESSAGE = "Denuncia enviada. La revisará una persona del equipo y te avisaremos de la decisión en «Avisos».";
export const CHAT_REPORT_PENDING_MESSAGE = "Ya has denunciado a esta persona y lo estamos revisando.";
export const BLOCK_CONFIRM_TEXT =
  "¿Bloquear a esta persona? Se cerrará la conversación y no podrá escribirte ni mostrar interés en tus anuncios. No se le avisa. Puedes deshacerlo en «Mi cuenta».";
/** Lo que ve cualquiera de las dos partes cuando la conversación está cerrada (también por un bloqueo). */
export const CONVERSATION_CLOSED_TEXT = "Esta conversación está cerrada. Ya no se pueden enviar mensajes.";
export const DECLINE_CONFIRM_TEXT =
  "¿Rechazar este interés? No podrás deshacerlo: se cerrará la conversación y esta persona no podrá volver a escribirte sobre este anuncio.";
export const DECLINE_HINT = "Rechazar es definitivo: no podrás deshacerlo.";
export const DECLINED_GUEST_TEXT =
  "Ya no puedes escribir sobre este anuncio: el rechazo es definitivo. Puedes seguir buscando y mostrar interés en otros anuncios.";
