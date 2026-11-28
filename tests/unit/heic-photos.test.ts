import { readFileSync } from "node:fs";

import libheif from "libheif-js";
import { describe, expect, it } from "vitest";

import { receiptPlan } from "@/lib/contracts/receipt-upload";
import { isAcceptedPhoto, isHeicFile, PHOTO_ACCEPT, PHOTO_UNREADABLE, sniffHeic } from "@/lib/images/compress";

// Foto HEIC real (640 × 480), la misma que usan las pruebas de navegador.
const heic = new Uint8Array(readFileSync("tests/e2e/fixtures/foto-iphone.heic"));

describe("fotos del iPhone (HEIC/HEIF)", () => {
  it("se reconocen por el tipo declarado o, si el sistema no lo da, por la extensión", () => {
    expect(isHeicFile({ type: "image/heic", name: "IMG_0001.HEIC" })).toBe(true);
    expect(isHeicFile({ type: "image/heif", name: "foto" })).toBe(true);
    // Windows y Linux no dan tipo a un .heic.
    expect(isHeicFile({ type: "", name: "IMG_0001.HEIC" })).toBe(true);
    expect(isHeicFile({ type: "application/octet-stream", name: "foto.heif" })).toBe(true);
    expect(isHeicFile({ type: "image/jpeg", name: "foto.heic" })).toBe(false);
    expect(isHeicFile({ type: "", name: "foto.gif" })).toBe(false);
    expect(isHeicFile({ type: "", name: "heic" })).toBe(false);
  });

  it("se aceptan como foto junto a JPG, PNG y WebP; lo demás no", () => {
    for (const type of ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]) {
      expect(isAcceptedPhoto({ type, name: "foto" })).toBe(true);
    }
    expect(isAcceptedPhoto({ type: "", name: "IMG_2.heic" })).toBe(true);
    expect(isAcceptedPhoto({ type: "image/gif", name: "a.gif" })).toBe(false);
    expect(isAcceptedPhoto({ type: "application/pdf", name: "a.pdf" })).toBe(false);
    expect(isAcceptedPhoto({ type: "", name: "a.txt" })).toBe(false);
  });

  it("el selector de ficheros las ofrece (tipo y extensión)", () => {
    for (const part of ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", ".heic", ".heif"]) {
      expect(PHOTO_ACCEPT.split(",")).toContain(part);
    }
  });

  it("se comprueban por sus primeros bytes, no por lo que dicen ser", () => {
    expect(sniffHeic(heic)).toBe(true);
    expect(sniffHeic(new Uint8Array(readFileSync("tests/e2e/fixtures/piso.png")))).toBe(false);
    expect(sniffHeic(new TextEncoder().encode("esto no es una foto, es texto"))).toBe(false);
    expect(sniffHeic(new Uint8Array(4))).toBe(false);
  });

  it("la librería convierte una foto HEIC real en píxeles", async () => {
    const [image] = new libheif.HeifDecoder().decode(heic);
    expect([image.get_width(), image.get_height()]).toEqual([640, 480]);
    const target = { data: new Uint8ClampedArray(640 * 480 * 4), width: 640, height: 480 };
    const result = await new Promise((resolve) => image.display(target, resolve));
    expect(result).toBeTruthy();
    // Píxeles opacos y con color (no una imagen vacía).
    expect(target.data[3]).toBe(255);
    expect(target.data.some((value, i) => i % 4 !== 3 && value > 0)).toBe(true);
    image.free();
  });

  it("un fichero que no es una foto no da imágenes", () => {
    expect(new libheif.HeifDecoder().decode(new TextEncoder().encode("no soy una foto")).length).toBe(0);
  });

  it("el resguardo de la fianza también las admite y las convierte", () => {
    expect(receiptPlan({ type: "image/heic", size: 4_000_000, name: "IMG_1.HEIC" })).toEqual({ action: "compress" });
    expect(receiptPlan({ type: "", size: 4_000_000, name: "resguardo.heic" })).toEqual({ action: "compress" });
  });

  it("si una foto no se puede procesar, el mensaje dice qué hacer y no es técnico", () => {
    expect(PHOTO_UNREADABLE).toContain("Prueba con otra");
    expect(PHOTO_UNREADABLE).not.toMatch(/error|heic|webp|formato/i);
  });
});
