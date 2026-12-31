import { expect, test } from "@playwright/test";

import { registerUser } from "./support";

test.skip(!process.env.NEXT_PUBLIC_SUPABASE_URL, "Hace falta Supabase");

test("guardar una búsqueda, quitar los emails y borrarla", async ({ page }) => {
  await registerUser(page, "Alba Alertas");
  await page.goto("/anuncios?tipo=room&provincia=Lugo&precio_max=400");
  await page.getByRole("button", { name: "Avísame cuando salga algo así" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Alerta guardada" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Lugo.*Hasta 400 €/ })).toBeVisible();
  await page.getByRole("button", { name: "Quitar emails" }).click();
  await expect(page.getByText("Aviso solo en Hommie.")).toBeVisible();
  await page.getByRole("button", { name: /Borrar la alerta/ }).click();
  await expect(page.getByText("No tienes ninguna.")).toBeVisible();
});
