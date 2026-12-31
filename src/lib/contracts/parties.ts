import { z } from "zod";

/**
 * Datos de identificación de cada parte de un contrato (RDL 29/2026, bloque 1):
 * DNI/NIE, domicilio a efectos de notificaciones y email. Los escribe cada
 * parte, se guardan en la tabla privada contract_parties (solo los leen las dos
 * partes) y entran en el texto firmado. Solo el número: nunca la imagen.
 * Nunca se mandan a Sentry, a los registros ni a los emails.
 */

const LETTERS = "TRWAGMYFPDXBNJZSQVHLCKE";

/** Quita espacios, puntos y guiones y pasa a mayúsculas. */
export function normalizeIdNumber(value: string): string {
  return value.replace(/[^0-9A-Za-z]/g, "").toUpperCase();
}

/** DNI (8 cifras y letra) o NIE (X, Y o Z, 7 cifras y letra), con la letra de control correcta. */
export function isValidSpanishId(value: string): boolean {
  const v = normalizeIdNumber(value);
  if (!/^([0-9]{8}|[XYZ][0-9]{7})[A-Z]$/.test(v)) return false;
  const n = Number(v.slice(0, 8).replace("X", "0").replace("Y", "1").replace("Z", "2"));
  return LETTERS[n % 23] === v[8];
}

export const ID_NUMBER_ERROR = "Escribe un DNI (8 cifras y letra) o un NIE (X, Y o Z, 7 cifras y letra) válido";

export const ID_TYPES = ["dni_nie", "passport"] as const;
export type IdType = (typeof ID_TYPES)[number];
export const ID_TYPE_LABELS: Record<IdType, string> = { dni_nie: "DNI o NIE", passport: "Pasaporte" };
export const PASSPORT_ERROR = "Escribe el número de tu pasaporte (letras y cifras, entre 5 y 20)";

/** Igual que el CHECK de la base de datos. */
export const isValidPassport = (value: string) => /^[A-Z0-9]{5,20}$/.test(value) && /[0-9]/.test(value);

export const partyDetailsSchema = z.object({
  id_type: z.enum(ID_TYPES).default("dni_nie"),
  id_number: z
    .string()
    .trim()
    .min(1, { error: "Escribe el número de tu documento" })
    .transform(normalizeIdNumber),
  address: z
    .string()
    .trim()
    .min(10, { error: "Escribe tu domicilio completo (calle, número, piso, código postal y localidad)" })
    .max(300, { error: "Como mucho 300 caracteres" }),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254, { error: "Escribe un email válido" })
    .refine((v) => z.email().safeParse(v).success, { error: "Escribe un email válido" }),
}).superRefine((v, ctx) => {
  const ok = v.id_type === "passport" ? isValidPassport(v.id_number) : isValidSpanishId(v.id_number);
  if (v.id_number && !ok) {
    ctx.addIssue({ code: "custom", path: ["id_number"], message: v.id_type === "passport" ? PASSPORT_ERROR : ID_NUMBER_ERROR });
  }
});
/** Sin `id_type` se entiende DNI/NIE. */
export type PartyDetails = Omit<z.infer<typeof partyDetailsSchema>, "id_type"> & { id_type?: IdType };
export type PartyRole = "landlord" | "tenant";

export const PARTY_DETAILS_HINT =
  "Hacen falta para el contrato: entran en el texto que se firma. Solo los veis las dos partes de este contrato. Guardamos el número, nunca una foto del documento.";
