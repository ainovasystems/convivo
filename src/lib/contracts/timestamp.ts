/**
 * Sello de tiempo RFC 3161 sobre un contrato firmado. Apagado mientras no exista
 * la variable TSA_URL. Un sello con valor de prueba reforzado (eIDAS) exige un
 * proveedor cualificado, que hay que contratar.
 */
import { createHash } from "node:crypto";

/** TimeStampReq en DER: versión 1, huella SHA-256 y certificado incluido. */
export function buildTimestampRequest(hashHex: string): Uint8Array<ArrayBuffer> {
  if (!/^[0-9a-f]{64}$/.test(hashHex)) throw new Error("Huella no válida");
  const algorithm = "300d06096086480165030402010500"; // SHA-256
  const imprint = `3031${algorithm}0420${hashHex}`;
  const body = `020101${imprint}0101ff`;
  return new Uint8Array(Buffer.from(`30${(body.length / 2).toString(16).padStart(2, "0")}${body}`, "hex"));
}

export function signedContractHash(documentHash: string, landlordSignedAt: string, tenantSignedAt: string) {
  return createHash("sha256").update(`${documentHash}|${landlordSignedAt}|${tenantSignedAt}`).digest("hex");
}

/** Devuelve la respuesta del proveedor en base64, o null si no concede el sello. */
export async function requestTimestamp(url: string, hashHex: string): Promise<string | null> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/timestamp-query" },
    body: buildTimestampRequest(hashHex),
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok || !res.headers.get("content-type")?.includes("timestamp-reply")) return null;
  return Buffer.from(await res.arrayBuffer()).toString("base64");
}
