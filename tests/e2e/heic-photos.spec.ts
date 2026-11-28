import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { hydrated, registerUser, requireSupabase } from "./support";

// Foto real en formato HEIC (el del iPhone). Chromium no sabe abrirla por sí mismo,
// así que estas pruebas pasan por la conversión propia (libheif) de principio a fin.
const HEIC = "tests/e2e/fixtures/foto-iphone.heic";

async function register(page: Page, name: string) {
  await registerUser(page, name, "heic");
  await hydrated(page.getByLabel("Foto de perfil"));
}

/**
 * Un fichero que dice ser HEIC pero no es una foto. Va a una carpeta temporal de
 * nombre sencillo: Chromium no carga ficheros de rutas con tildes o flechas (como
 * las de `test-results`) y el campo se quedaba vacío sin dar error.
 */
function brokenHeic() {
  const path = join(mkdtempSync(join(tmpdir(), "hommie-e2e-")), "rota.heic");
  writeFileSync(path, "esto no es una foto");
  return path;
}

test.describe("fotos del iPhone (HEIC)", () => {
  requireSupabase();

  test("foto de perfil: se convierte sola y se guarda con el perfil, sin perder lo escrito", async ({ page }) => {
    await register(page, "Iria Heic");
    await page.getByLabel("Sobre ti").fill("Me gusta la montaña y cocinar para los compañeros de piso los domingos.");

    await page.getByLabel("Foto de perfil").setInputFiles(HEIC);
    await expect(page.getByAltText("Previsualización de tu nueva foto")).toBeVisible();
    await expect(page.getByText("Se guardará al pulsar «Guardar perfil».")).toBeVisible();
    await page.getByRole("button", { name: "Guardar perfil" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Perfil y foto guardados." })).toBeVisible();
    await expect(page.getByLabel("Sobre ti")).toHaveValue(/Me gusta la montaña/);

    // La foto guardada es una imagen normal que el navegador sí sabe pintar.
    await page.getByRole("link", { name: "Ver mi perfil público" }).click();
    const avatar = page.getByAltText("Foto de Iria Heic").first();
    await expect(avatar).toBeVisible();
    await expect.poll(() => avatar.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  });

  test("foto de perfil que no se puede procesar: mensaje claro, nada técnico, y lo escrito sigue ahí", async ({ page }) => {
    await register(page, "Xoel Heic");
    await page.getByLabel("Sobre ti").fill("Trabajo en remoto y busco un piso tranquilo cerca del centro de la ciudad.");
    await page.getByLabel("Foto de perfil").setInputFiles(brokenHeic());
    const error = page.locator("#avatar-error");
    await expect(error).toHaveText("No hemos podido procesar esa foto. Prueba con otra.");
    await page.getByRole("button", { name: "Guardar perfil" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "No se ha guardado: la foto elegida no vale" })).toBeVisible();
    await expect(page.getByLabel("Sobre ti")).toHaveValue(/Trabajo en remoto/);
    // Con otra foto (también del iPhone) ya se puede guardar.
    await page.getByLabel("Foto de perfil").setInputFiles(HEIC);
    await expect(page.getByAltText("Previsualización de tu nueva foto")).toBeVisible();
    await page.getByRole("button", { name: "Guardar perfil" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Perfil y foto guardados." })).toBeVisible();
  });

  test("fotos de un anuncio: una HEIC se sube como las demás y una rota se explica", async ({ page }) => {
    await register(page, "Noa Heic");
    await page.goto("/publicar");
    await page.getByRole("button", { name: /^Habitación/ }).click();
    await expect(page).toHaveURL(/\/publicar\/[0-9a-f-]{36}\?paso=datos/);
    await page.goto(page.url().replace("paso=datos", "paso=fotos"));

    const input = page.getByLabel(/Añadir fotos/);
    await hydrated(input);
    await input.setInputFiles(brokenHeic());
    await expect(page.getByRole("alert").filter({ hasText: "No hemos podido procesar «rota.heic»" })).toContainText("Prueba con otra foto");

    await input.setInputFiles([HEIC, "tests/e2e/fixtures/piso.png"]);
    await expect(page.getByText("2 fotos añadidas.")).toBeVisible();
    await expect(page.getByText("Portada", { exact: true })).toBeVisible();
    // La portada (la HEIC, ya convertida) se ve de verdad.
    const cover = page.getByAltText("Foto 1", { exact: true });
    await expect.poll(() => cover.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  });
});
