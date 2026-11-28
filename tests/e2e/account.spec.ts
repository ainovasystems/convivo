import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";

import { requireSupabase, uniqueEmail } from "./support";

const PASSWORD = "contraseña-segura-123";

test.describe("RGPD: mis datos, borrar la cuenta y textos legales", () => {
  requireSupabase();

  test("descargar mis datos y borrar la cuenta (con confirmación)", async ({ page }) => {
    const email = uniqueEmail("rgpd");
    const name = `Lucía ${Math.random().toString(36).slice(2, 6)}`;
    await page.goto("/registro");
    await page.getByLabel("Nombre").fill(name);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Contraseña", { exact: true }).fill(PASSWORD);
    await page.getByLabel("Tengo 18 años o más.").check();
    await page.getByLabel(/Acepto las condiciones/).check();
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(page).toHaveURL(/\/perfil\/editar/);

    // Solo cookies de sesión de Supabase (por eso no hay banner de cookies).
    const cookies = await page.context().cookies();
    expect(cookies.length).toBeGreaterThan(0);
    expect(cookies.filter((c) => !c.name.startsWith("sb-")).map((c) => c.name)).toEqual([]);

    await page.getByRole("link", { name: "Mi cuenta y mis datos" }).click();
    await expect(page).toHaveURL(/\/cuenta$/);

    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("link", { name: "Descargar mis datos" }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^hommie-mis-datos-\d{4}-\d{2}-\d{2}\.json$/);
    const data = JSON.parse(await readFile((await download.path())!, "utf8"));
    expect(data.cuenta.email).toBe(email);
    expect(data.perfil.display_name).toBe(name);
    expect(data).toHaveProperty("resenas_escritas");

    // Sin escribir BORRAR no se borra nada.
    await page.getByLabel("Para confirmar, escribe BORRAR").fill("borrar");
    await page.getByRole("button", { name: "Borrar mi cuenta para siempre" }).click();
    await expect(page.getByText("Escribe BORRAR en mayúsculas para confirmar")).toBeVisible();

    await page.getByLabel("Para confirmar, escribe BORRAR").fill("BORRAR");
    await page.getByRole("button", { name: "Borrar mi cuenta para siempre" }).click();
    await expect(page).toHaveURL(/\/\?cuenta=borrada$/);
    await expect(page.getByText("Tu cuenta se ha borrado")).toBeVisible();

    // Ya no se puede entrar con esa cuenta.
    await page.goto("/entrar");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Contraseña", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "incorrectos" })).toBeVisible();

    // Si vuelve con el mismo email, su perfil lo dice (y recupera su historial de reseñas).
    await page.goto("/registro");
    await page.getByLabel("Nombre").fill(`${name} Bis`);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Contraseña", { exact: true }).fill(PASSWORD);
    await page.getByLabel("Tengo 18 años o más.").check();
    await page.getByLabel(/Acepto las condiciones/).check();
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(page).toHaveURL(/\/perfil\/editar/);
    await page.goto("/perfil");
    await expect(page.getByText("Cuenta nueva")).toBeVisible();
    await expect(page.getByText(/Volvió a Hommie con el mismo email/)).toBeVisible();
  });

  test("la descarga de datos exige sesión", async ({ request }) => {
    const res = await request.get("/api/mis-datos");
    expect(res.status()).toBe(401);
  });

  test("privacidad y condiciones son borradores enlazados desde el registro y el pie", async ({ page }) => {
    await page.goto("/registro");
    await expect(page.getByRole("link", { name: "política de privacidad" })).toHaveAttribute("href", "/privacidad");
    await expect(page.getByRole("link", { name: "condiciones de uso" })).toHaveAttribute("href", "/terminos");
    for (const [path, title] of [
      ["/privacidad", "Política de privacidad"],
      ["/terminos", "Condiciones de uso"],
    ]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
      await expect(page.getByText("Borrador pendiente de revisión legal")).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Pie de página" }).getByRole("link", { name: "Privacidad" })).toBeVisible();
    }
  });
});

test.describe("«Mi cuenta» a la vista (bloque 5)", () => {
  requireSupabase();

  test("se llega desde el propio perfil y desde el menú, y sigue teniendo lo de siempre", async ({ page }) => {
    await page.goto("/entrar");
    await page.getByLabel("Email").fill("ana@convivo.test");
    await page.getByLabel("Contraseña", { exact: true }).fill("convivo-dev-1234");
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByRole("button", { name: "Salir" })).toBeVisible();

    // 1. En el perfil propio, sin pasar por «Editar perfil».
    await page.goto("/perfil");
    const section = page.getByRole("region", { name: "Mi cuenta" });
    await expect(section.getByText("Este apartado solo lo ves tú.")).toBeVisible();
    await section.getByRole("link", { name: "Personas bloqueadas" }).click();
    await expect(page).toHaveURL(/\/cuenta#bloqueos$/);
    await expect(page.getByRole("region", { name: "Personas bloqueadas" })).toBeVisible();
    await page.goto("/perfil");
    await section.getByRole("link", { name: "Mi cuenta y mis datos" }).click();
    await expect(page).toHaveURL(/\/cuenta$/);

    // 2. Dentro está lo de siempre: datos, personas bloqueadas y borrado de la cuenta.
    await expect(page.getByRole("heading", { level: 1, name: "Mi cuenta y mis datos" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Descargar mis datos" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Personas bloqueadas" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Borrar mi cuenta" })).toBeVisible();
    // Sin cambio de contraseña ni de email (decisión 81).
    await expect(page.getByText(/cambiar (la |mi )?(contraseña|email)/i)).toHaveCount(0);

    // 3. En el menú de arriba, en móvil y en escritorio, desde cualquier pantalla.
    await page.goto("/anuncios");
    await page.getByRole("banner").getByRole("link", { name: "Mi cuenta", exact: true }).click();
    await expect(page).toHaveURL(/\/cuenta$/);

    // 4. En el perfil de otra persona no sale el apartado.
    await page.goto("/perfil/a0000000-0000-4000-8000-000000000002");
    await expect(page.getByRole("heading", { level: 1, name: "Brais Lorenzo" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Mi cuenta" })).toHaveCount(0);
  });

  test("sin sesión, el perfil de otra persona no enseña «Mi cuenta» ni el menú lo ofrece", async ({ page }) => {
    await page.goto("/perfil/a0000000-0000-4000-8000-000000000002");
    await expect(page.getByRole("heading", { level: 1, name: "Brais Lorenzo" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Mi cuenta/ })).toHaveCount(0);
  });
});
