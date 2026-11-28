import { expect, test, type Locator, type Page } from "@playwright/test";

/** Las pruebas que tocan datos se saltan si no hay Supabase configurado. */
export function requireSupabase() {
  test.skip(
    !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    "Necesita Supabase (npx supabase start y .env.local)",
  );
}

export function uniqueEmail(prefix: string) {
  return `${prefix}.${Date.now()}.${Math.random().toString(36).slice(2, 7)}@convivo.test`;
}

/**
 * Espera a que React haya «hidratado» un elemento (ya atiende sus eventos). Elegir un
 * fichero o pulsar un botón justo al cargar la página, antes de eso, no hace nada: era
 * una de las causas de los fallos intermitentes cuando las pruebas van muy cargadas.
 */
export async function hydrated(locator: Locator) {
  await expect
    .poll(() => locator.evaluate((el) => Object.keys(el).some((key) => key.startsWith("__reactProps"))))
    .toBe(true);
}

/** Crea una cuenta nueva y la deja con la sesión iniciada (en local no hay que confirmar el email). */
export async function registerUser(page: Page, name: string, prefix = "e2e") {
  await page.goto("/registro");
  await page.getByLabel("Nombre").fill(name);
  await page.getByLabel("Email").fill(uniqueEmail(prefix));
  await page.getByLabel("Contraseña", { exact: true }).fill("contraseña-segura-123");
  await page.getByLabel("Tengo 18 años o más.").check();
  await page.getByLabel(/Acepto las condiciones/).check();
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page).toHaveURL(/\/perfil\/editar/);
}

/**
 * Con sesión iniciada, la barra y las pestañas enlazan al perfil propio (`/perfil/<id>`).
 * «Salir» ya no está en la barra (bloque 6): vive en las opciones del perfil.
 */
const ownProfileLink = (page: Page) => page.locator('header a[href^="/perfil/"], nav[aria-label="Navegación principal"] a[href^="/perfil/"]').first();

/** Espera a que la sesión esté iniciada (sustituye a «se ve el botón Salir»). */
export async function expectLoggedIn(page: Page) {
  await expect(ownProfileLink(page)).toBeAttached();
}

/** Identificador de la cuenta con la que se ha entrado. */
export async function myProfileId(page: Page): Promise<string> {
  await expectLoggedIn(page);
  return (await ownProfileLink(page).getAttribute("href"))!.split("/").pop()!;
}

/** Cierra la sesión como lo hace una persona: Perfil → Salir. */
export async function logout(page: Page) {
  await page.goto("/perfil");
  await page.getByRole("navigation", { name: "Tus opciones" }).getByRole("button", { name: "Salir" }).click();
  await expect(page.getByRole("link", { name: "Entrar" }).first()).toBeVisible();
}
