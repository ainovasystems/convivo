import { findPersonalData } from "@/lib/moderation/personal-data";

/** Aviso fijo del chat para quien busca casa: dice solo lo que se pierde, sin acusar a nadie. */
export const SIGN_INSIDE_WARNING =
  "Si te piden firmar fuera, te quedas sin contrato guardado, sin inventario, sin seguimiento de la fianza y sin reseña. A ti no te cuesta nada.";

/** ¿Se ha pasado por el chat un teléfono o una cuenta bancaria? */
export function mentionsContactOrBank(bodies: string[]): boolean {
  return bodies.some((body) => findPersonalData(body).some((k) => k === "phone" || k === "payment"));
}
