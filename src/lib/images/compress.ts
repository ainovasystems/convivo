/** Tamaño final para que el lado mayor no pase de `max` (sin ampliar nunca). */
export function fitWithin(width: number, height: number, max: number) {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** Formatos de foto que se pueden elegir. Todo acaba convertido en el navegador. */
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
/** Las fotos del iPhone (HEIC/HEIF), con los tipos que declaran los distintos navegadores. */
export const HEIC_TYPES = ["image/heic", "image/heif", "image/heic-sequence", "image/heif-sequence"] as const;
/** Valor de `accept` de los campos de fotos: incluye la extensión porque Windows y Linux no dan tipo a un .heic. */
export const PHOTO_ACCEPT = [...PHOTO_TYPES, "image/heic", "image/heif", ".heic", ".heif"].join(",");

/** Mensaje único cuando una foto no se puede abrir o convertir: nunca un error técnico. */
export const PHOTO_UNREADABLE = "No hemos podido procesar esa foto. Prueba con otra.";

type FileLike = { type: string; name: string };

/** ¿Es una foto del iPhone (HEIC/HEIF)? Por el tipo declarado o, si viene vacío, por la extensión. */
export function isHeicFile(file: FileLike): boolean {
  const type = file.type.toLowerCase();
  if ((HEIC_TYPES as readonly string[]).includes(type)) return true;
  return (type === "" || type === "application/octet-stream") && /\.hei[cf]$/i.test(file.name);
}

/** ¿Se puede elegir como foto? JPG, PNG, WebP o HEIC/HEIF. */
export function isAcceptedPhoto(file: FileLike): boolean {
  return (PHOTO_TYPES as readonly string[]).includes(file.type.toLowerCase()) || isHeicFile(file);
}

// Marcas («brands») de la cabecera `ftyp` de un fichero HEIC/HEIF.
const HEIF_BRANDS = ["heic", "heix", "heim", "heis", "hevc", "hevx", "hevm", "hevs", "mif1", "msf1"];

/** Mira los primeros bytes: el tipo declarado y la extensión pueden faltar o mentir. */
export function sniffHeic(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false;
  const text = (from: number) => String.fromCharCode(...bytes.slice(from, from + 4));
  return text(4) === "ftyp" && HEIF_BRANDS.includes(text(8));
}

/**
 * Decodifica una foto HEIC/HEIF con libheif (la misma librería que usan los
 * sistemas operativos), compilada a JavaScript. Solo se descarga cuando hace
 * falta: Safari abre estas fotos por sí mismo y no llega aquí.
 */
async function decodeHeic(file: Blob): Promise<ImageData> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!sniffHeic(bytes)) throw new Error("No es una foto HEIC");
  const { default: libheif } = await import("libheif-js");
  const decoder = new libheif.HeifDecoder();
  const images = decoder.decode(bytes);
  const image = images.find((item) => item.is_primary()) ?? images[0];
  if (!image) throw new Error("La foto HEIC no tiene imagen");
  try {
    const width = image.get_width();
    const height = image.get_height();
    const pixels = new ImageData(width, height);
    await new Promise<void>((resolve, reject) => {
      image.display(pixels, (result: unknown) => (result ? resolve() : reject(new Error("No se pudo leer la foto HEIC"))));
    });
    return pixels;
  } finally {
    for (const item of images) item.free();
  }
}

/**
 * Abre la foto. Primero con el navegador (JPG, PNG, WebP y, en Safari, HEIC); si
 * no sabe, se prueba como HEIC con libheif, que ya la entrega bien orientada.
 */
async function openImage(file: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch (nativeError) {
    let pixels: ImageData;
    try {
      pixels = await decodeHeic(file);
    } catch {
      throw nativeError;
    }
    return createImageBitmap(pixels);
  }
}

/**
 * Redimensiona y comprime una imagen en el navegador antes de subirla:
 * lado mayor ≤ 1600 px, formato WebP. Respeta la orientación EXIF.
 * Además elimina los metadatos (p. ej. la ubicación GPS de la foto).
 * Las fotos HEIC/HEIF del iPhone se convierten igual, con la misma calidad.
 */
export async function compressImage(file: Blob, max = 1600, quality = 0.82): Promise<Blob> {
  const bitmap = await openImage(file);
  const { width, height } = fitWithin(bitmap.width, bitmap.height, max);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No se pudo procesar la imagen");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality));
  if (!blob) throw new Error("No se pudo comprimir la imagen");
  return blob;
}
