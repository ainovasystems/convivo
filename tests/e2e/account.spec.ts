import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";

import { expectLoggedIn, logout, requireSupabase, uniqueEmail } from "./support";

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

    // A «Mi cuenta» se llega desde las opciones del propio perfil.
    await page.goto("/perfil");
    // Quien no administra no ve «Administración».
    await expect(page.getByRole("navigation", { name: "Tus opciones" }).getByRole("link", { name: /^Administración/ })).toHaveCount(0);
    await page.getByRole("navigation", { name: "Tus opciones" }).getByRole("link", { name: /^Mi cuenta/ }).click();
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

test.describe("navegación mínima: las opciones de la cuenta están en el perfil (bloque 6)", () => {
  requireSupabase();

  test("el perfil propio enseña una lista con una fila por cosa, y la barra no la repite", async ({ page }) => {
    await page.goto("/entrar");
    await page.getByLabel("Email").fill("ana@convivo.test");
    await page.getByLabel("Contraseña", { exact: true }).fill("convivo-dev-1234");
    await page.getByRole("button", { name: "Entrar" }).click();
    await expectLoggedIn(page);

    // 1. La barra de arriba: un solo acceso a la persona, sin «Mi cuenta», «Contratos», «Reseñas» ni «Salir».
    await page.goto("/anuncios");
    const bar = page.getByRole("banner");
    for (const name of ["Mi cuenta", "Mi perfil", "Contratos", "Reseñas"]) {
      await expect(bar.getByRole("link", { name, exact: true })).toHaveCount(0);
    }
    await expect(bar.getByRole("button", { name: "Salir" })).toHaveCount(0);
    // Un único «Perfil» a la vista (arriba en escritorio, en las pestañas en móvil).
    await expect(page.getByRole("link", { name: "Perfil", exact: true })).toHaveCount(1);
    await page.getByRole("link", { name: "Perfil", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Ana Varela" })).toBeVisible();

    // 2. Las opciones, cada una una vez y en una sola lista.
    const options = page.getByRole("navigation", { name: "Tus opciones" });
    // (Otras pruebas nombran administradora a Ana, y entonces tiene además «Administración»: no se cuenta el total.)
    for (const name of [/^Editar perfil/, /^Mi cuenta/, /^Mis anuncios/, /^Estancias/, /^Contratos/, /^Reseñas/]) {
      await expect(options.getByRole("link", { name })).toHaveCount(1);
    }
    await expect(options.getByRole("button", { name: "Salir" })).toBeVisible();
    // Sin el cuadro de dos botones ni enlaces sueltos repetidos junto al nombre.
    await expect(page.getByRole("link", { name: "Personas bloqueadas", exact: true })).toHaveCount(0);
    await expect(page.getByRole("link", { name: /^Mi cuenta/ })).toHaveCount(1);
    await expect(page.getByRole("link", { name: /^Editar perfil/ })).toHaveCount(1);

    // 3. «Mi cuenta»: una pantalla con todo junto, con lo de siempre.
    await options.getByRole("link", { name: /^Mi cuenta/ }).click();
    await expect(page).toHaveURL(/\/cuenta$/);
    await expect(page.getByRole("heading", { level: 1, name: "Mi cuenta" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Descargar mis datos" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Personas bloqueadas" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Borrar mi cuenta" })).toBeVisible();
    // Sin cambio de contraseña ni de email (decisión 81).
    await expect(page.getByText(/cambiar (la |mi )?(contraseña|email)/i)).toHaveCount(0);

    // 4. «Editar perfil» ya no lleva el enlace antiguo a la cuenta.
    await page.goto("/perfil/editar");
    await expect(page.getByRole("heading", { level: 1, name: "Editar perfil" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Mi cuenta/ })).toHaveCount(0);

    // 5. «Avisos» ya no repite los accesos a contratos, reseñas, estancias y anuncios.
    await page.goto("/avisos");
    await expect(page.getByRole("heading", { level: 1, name: "Avisos" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Accesos directos" })).toHaveCount(0);

    // 6. En el perfil de otra persona no hay opciones.
    await page.goto("/perfil/a0000000-0000-4000-8000-000000000002");
    await expect(page.getByRole("heading", { level: 1, name: "Brais Lorenzo" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Tus opciones" })).toHaveCount(0);

    // 7. «Salir» está en las opciones del perfil.
    await logout(page);
  });

  test("sin sesión, un perfil no enseña opciones y el pie ofrece «Crear cuenta»", async ({ page }) => {
    await page.goto("/perfil/a0000000-0000-4000-8000-000000000002");
    await expect(page.getByRole("heading", { level: 1, name: "Brais Lorenzo" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Tus opciones" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: /Mi cuenta|Editar perfil/ })).toHaveCount(0);
    await expect(page.getByRole("navigation", { name: "Pie de página" }).getByRole("link", { name: "Crear cuenta" })).toBeVisible();
  });
});
