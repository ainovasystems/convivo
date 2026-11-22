import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";

import { requireSupabase, uniqueEmail } from "./support";

/** Arreglos de la auditoría 4A: pantallas y textos (menores 5, 6, 8, 11, 13 y archivar). */

const PASSWORD = "convivo-e2e-1234";
const CLOSED_SEED_LISTING = "b0000000-0000-4000-8000-000000000006";

function adminClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
}

/** Cuenta nueva (en local no hay confirmación de email: entra directamente). Devuelve su id. */
async function signUp(page: Page, name: string): Promise<string> {
  await page.goto("/registro");
  await page.getByLabel("Nombre").fill(name);
  await page.getByLabel("Email").fill(uniqueEmail("bloque4a"));
  await page.getByLabel("Contraseña", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Tengo 18 años o más.").check();
  await page.getByLabel(/Acepto las condiciones/).check();
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page).toHaveURL(/\/perfil\/editar/);
  await page.goto("/perfil");
  await expect(page).toHaveURL(/\/perfil\/[0-9a-f-]{36}$/);
  return page.url().split("/").pop()!;
}

test.describe("arreglos de la auditoría 4A", () => {
  requireSupabase();

  test("búsqueda: precio al revés avisa sin chip y una ciudad no duplica su chip", async ({ page }) => {
    await page.goto("/anuncios?precio_min=500&precio_max=100");
    const aviso = page.getByTestId("price-inverted");
    await expect(aviso).toContainText("El precio mínimo (500 €) es mayor que el máximo (100 €)");
    await expect(page.getByText("500–100 €")).toHaveCount(0);
    await aviso.getByRole("link", { name: "Buscar entre 100 y 500 €" }).click();
    await expect(page).toHaveURL(/precio_min=100&precio_max=500/);

    await page.goto("/anuncios?ciudad=lugo&provincia=Lugo");
    await expect(page.getByRole("link", { name: /Quitar filtro.*Lugo/ })).toHaveCount(1);
  });

  test("publicar: un doble clic crea un solo borrador; fechas y revisión claras", async ({ page }) => {
    await signUp(page, "Doble Clic E2E");
    await page.goto("/publicar");
    await page.getByRole("button", { name: /^Habitación/ }).dblclick();
    await expect(page).toHaveURL(/\/publicar\/[0-9a-f-]{36}\?paso=datos/);

    // Fecha pasada: se avisa en su campo mientras se escribe.
    await page.getByLabel("Disponible desde").fill("2020-01-01");
    await expect(page.locator("#availableFrom-error")).toContainText("no puede ser una fecha pasada");
    await page.getByLabel("Disponible desde").fill(`${new Date().getFullYear() + 1}-09-01`);
    await expect(page.locator("#availableFrom-error")).toHaveCount(0);
    await page.getByLabel("Fianza (€)").fill("400");
    await page.getByLabel("Descripción").fill("Habitación luminosa con escritorio y armario empotrado, cerca de la universidad.");
    await expect(page.getByRole("status").filter({ hasText: "Guardado." })).toBeVisible();

    await page.getByRole("button", { name: "4. Revisión" }).click();
    await expect(page.getByText("Sin elegir: se publicará sin fecha de fin.")).toBeVisible();
    await expect(page.getByText("400 €", { exact: true })).toBeVisible();
    await expect(page.getByText(/Habitación luminosa con escritorio/)).toBeVisible();
    await expect(page.getByText(/Sin fotos: los anuncios con fotos/)).toBeVisible();

    await page.goto("/mis-anuncios");
    await expect(page.getByText("Borrador sin título")).toHaveCount(1);
  });

  test("mis anuncios: un anuncio cerrado se archiva y se devuelve a la lista", async ({ page }) => {
    const owner = await signUp(page, "Archivo E2E");
    const admin = adminClient();
    const { data: seed } = await admin.from("listings").select("*").eq("id", CLOSED_SEED_LISTING).single();
    expect(seed).toBeTruthy();
    const title = `Cerrado para archivar ${Date.now()}`;
    const copy: Record<string, unknown> = { ...seed! };
    for (const k of ["id", "created_at", "updated_at", "published_at"]) delete copy[k];
    const { error } = await admin.from("listings").insert({ ...copy, owner_id: owner, title, photos: [], status: "closed" });
    expect(error).toBeNull();

    await page.goto("/mis-anuncios");
    const item = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: title }) });
    await item.getByRole("button", { name: "Archivar" }).click();
    const archived = page.getByTestId("archived-listings");
    await expect(archived).toContainText("Archivados (1)");
    await expect(page.getByRole("link", { name: title })).toBeHidden(); // dentro del desplegable cerrado
    await archived.getByText("Archivados (1)").click();
    await archived.getByRole("button", { name: "Devolver a la lista" }).click();
    await expect(page.getByTestId("archived-listings")).toHaveCount(0);
    await expect(page.getByRole("link", { name: title })).toBeVisible();
  });
});
