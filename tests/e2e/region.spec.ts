import { expect, test } from "@playwright/test";

const hasSupabase = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL);
test.skip(!hasSupabase, "Sin base de datos");

test("al entrar se elige la comunidad y la búsqueda la respeta", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Galicia", exact: true }).click();
  await expect(page).toHaveURL(/\/anuncios\?zona=ES-GA/);
  await expect(page.getByRole("link", { name: "Quitar filtro: Galicia" })).toBeVisible();

  // La zona se recuerda.
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "¿Dónde buscas?" })).toHaveCount(0);
  await page.goto("/anuncios");
  await expect(page.getByRole("link", { name: "Quitar filtro: Galicia" })).toBeVisible();

  await page.getByRole("link", { name: "Quitar filtro: Galicia" }).click();
  await expect(page).toHaveURL(/zona=es/);
  await expect(page.getByRole("link", { name: /Quitar filtro/ })).toHaveCount(0);
});
