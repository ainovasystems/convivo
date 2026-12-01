import { expect, test, type Page } from "@playwright/test";

import { registerUser, requireSupabase } from "./support";

/**
 * RDL 29/2026, bloque 2 (anuncios): quien publica entiende las normas por los
 * avisos de la propia pantalla. Tres recorridos: un temporal, un realquiler y
 * uno bloqueado por el filtro de expresiones discriminatorias.
 */

const nextYear = new Date().getFullYear() + 1;
// Sin cifras en los textos públicos de prueba (el control de datos personales podría saltar).
const suffix = () => Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 6);

async function startListing(page: Page, kind: RegExp, name: string) {
  await registerUser(page, name, "rdl");
  await page.goto("/publicar");
  await page.getByRole("button", { name: kind }).click();
  await expect(page).toHaveURL(/\/publicar\/[0-9a-f-]{36}\?paso=datos/);
}

async function fillBasics(page: Page, title: string, city: string) {
  await page.getByLabel("Título").fill(title);
  await page.getByLabel("Descripción").fill("Vivienda luminosa y tranquila, bien comunicada y con buena convivencia en el edificio.");
  await page.getByLabel("Ciudad").fill(city);
  await page.getByLabel("Precio (€/mes)").fill("450");
  await page.getByLabel("Disponible desde").fill(`${nextYear}-01-15`);
}

async function goToReview(page: Page, steps: number) {
  for (let i = 0; i < steps; i++) await page.getByRole("button", { name: "Siguiente →" }).click();
  await expect(page.getByRole("heading", { name: "Revisión" })).toBeVisible();
}

test.describe("normas de publicación (RDL 29/2026)", () => {
  requireSupabase();

  test("temporal: duración mínima, causa obligatoria y aviso de zona tensionada", async ({ page }) => {
    const title = `Habitación temporal ${suffix()}`;
    await startListing(page, /^Habitación/, "Tania Temporal");
    await fillBasics(page, title, "A Coruña");
    // A Coruña está en zona tensionada: solo se avisa.
    await expect(page.getByTestId("tensioned-zone-notice")).toHaveText(/declarada tensionada.*Compruébalo antes de publicar/);

    await page.getByLabel("Periodo de alquiler").selectOption("fixed");
    await page.getByLabel("Hasta (último día)").fill(`${nextYear}-02-01`);
    // Menos de 32 días: la app explica que Hommie es solo para más de 31 días.
    await expect(page.locator("#availableUntil-error")).toHaveText(/solo para alquileres de más de 31 días/);
    await page.getByLabel("Hasta (último día)").fill(`${nextYear}-06-15`);
    await expect(page.locator("#availableUntil-error")).toHaveCount(0);

    await page.getByLabel("Publicas como").selectOption("individual");
    await page.getByLabel("Tu relación con la vivienda").selectOption("owner");
    await expect(page.getByRole("status").filter({ hasText: "Guardado." })).toBeVisible();

    // Sin causa no se publica, y la revisión dice qué falta.
    await goToReview(page, 2);
    await expect(page.getByText(/Elige la causa del alquiler temporal/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Publicar anuncio" })).toBeDisabled();

    await page.getByRole("button", { name: "2. Datos" }).click();
    await page.getByLabel("Causa del alquiler temporal").selectOption("work");
    await goToReview(page, 2);
    await expect(page.getByText("Todo listo.")).toBeVisible();
    await page.getByRole("button", { name: "Publicar anuncio" }).click();

    await expect(page).toHaveURL(/\/anuncios\/[0-9a-f-]{36}\?publicado=1/);
    const tags = page.getByRole("list", { name: "Sobre el anuncio" });
    await expect(tags.getByText("Particular", { exact: true })).toBeVisible();
    await expect(tags.getByText("Alquiler temporal por trabajo")).toBeVisible();
  });

  test("realquiler: sin el consentimiento escrito del propietario no se publica", async ({ page }) => {
    const title = `Piso realquilado ${suffix()}`;
    await startListing(page, /^Piso entero/, "Rubén Realquila");
    await fillBasics(page, title, "Lugo");
    // En Lugo no hay aviso de zona tensionada.
    await expect(page.getByTestId("tensioned-zone-notice")).toHaveCount(0);
    await page.getByLabel("Periodo de alquiler").selectOption("indefinite");
    await page.getByLabel("Publicas como").selectOption("professional");

    const consent = page.getByLabel("Tengo el consentimiento escrito del propietario para realquilar");
    await expect(consent).toHaveCount(0);
    await page.getByLabel("Tu relación con la vivienda").selectOption("tenant");
    await expect(consent).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "Guardado." })).toBeVisible();

    await goToReview(page, 2);
    await expect(page.getByText(/hace falta el consentimiento escrito del propietario/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Publicar anuncio" })).toBeDisabled();

    await page.getByRole("button", { name: "2. Datos" }).click();
    await consent.check();
    await goToReview(page, 2);
    await expect(page.getByText("Todo listo.")).toBeVisible();
    await page.getByRole("button", { name: "Publicar anuncio" }).click();

    await expect(page).toHaveURL(/\/anuncios\/[0-9a-f-]{36}\?publicado=1/);
    await expect(page.getByRole("list", { name: "Sobre el anuncio" }).getByText("Profesional", { exact: true })).toBeVisible();
  });

  test("el filtro bloquea una exclusión por discapacidad, dice qué frase falla y deja corregirla", async ({ page }) => {
    const title = `Habitación accesible ${suffix()}`;
    await startListing(page, /^Habitación/, "Diana Filtro");
    await fillBasics(page, title, "Lugo");
    await page.getByLabel("Publicas como").selectOption("individual");
    await page.getByLabel("Tu relación con la vivienda").selectOption("owner");

    const description = page.getByLabel("Descripción");
    await description.fill("Habitación tranquila y luminosa en el centro. No se admiten personas con discapacidad.");
    await expect(page.locator("#description-error")).toHaveText(/discapacidad.*«No se admiten personas con discapacidad»/);

    await goToReview(page, 2);
    await expect(page.getByRole("button", { name: "Publicar anuncio" })).toBeDisabled();

    // «Solo chicas» o «estudiantes» no se bloquean (van a las preguntas del abogado).
    await page.getByRole("button", { name: "2. Datos" }).click();
    await description.fill("Habitación tranquila y luminosa en el centro. Ideal para estudiantes, solo chicas.");
    await expect(page.locator("#description-error")).toHaveCount(0);
    await goToReview(page, 2);
    await expect(page.getByText("Todo listo.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Publicar anuncio" })).toBeEnabled();
  });
});
