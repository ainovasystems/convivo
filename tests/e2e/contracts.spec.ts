import { expect, test, type Browser, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

import { expectLoggedIn, requireSupabase, uniqueEmail } from "./support";

// Habitación en Elviña (A Coruña) del seed, de Diego.
const LISTING = "/anuncios/b0000000-0000-4000-8000-000000000005";
// Foto real en formato HEIC (el del iPhone): Chromium no la abre por sí mismo, se convierte con libheif.
const HEIC = "tests/e2e/fixtures/foto-iphone.heic";

/**
 * Copia propia de la habitación de Elviña: al firmar, el anuncio se pausa solo y
 * otras pruebas necesitan que el del seed siga publicado.
 */
async function ownRoomCopy(suffix: string, asFlat = false) {
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  const seed = LISTING.split("/").pop()!;
  const { data: row } = await admin.from("listings").select("*").eq("id", seed).single().throwOnError();
  const { data: address } = await admin.from("listing_addresses").select("*").eq("listing_id", seed).maybeSingle();
  const { data: copy } = await admin
    .from("listings")
    .insert({
      ...row,
      id: undefined,
      title: `Habitación para firmar ${suffix}`,
      photos: [],
      ...(asFlat ? { kind: "flat", current_flatmates: null } : {}),
    })
    .select("id")
    .single()
    .throwOnError();
  if (address) await admin.from("listing_addresses").insert({ ...address, listing_id: copy.id }).throwOnError();
  return `/anuncios/${copy.id}`;
}

/** Las acciones definitivas piden confirmación con un diálogo del navegador: aquí se acepta siempre. */
async function newPage(browser: Browser) {
  const page = await (await browser.newContext()).newPage();
  page.on("dialog", (dialog) => void dialog.accept());
  return page;
}

async function newUser(browser: Browser, name: string) {
  const page = await newPage(browser);
  await page.goto("/registro");
  await page.getByLabel("Nombre").fill(name);
  await page.getByLabel("Email").fill(uniqueEmail("contrato"));
  await page.getByLabel("Contraseña", { exact: true }).fill("contraseña-segura-123");
  await page.getByLabel("Tengo 18 años o más.").check();
  await page.getByLabel(/Acepto las condiciones/).check();
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page).toHaveURL(/\/perfil\/editar/);
  return page;
}

async function login(browser: Browser, email: string) {
  const page = await newPage(browser);
  await page.goto("/entrar");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill("convivo-dev-1234");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expectLoggedIn(page);
  return page;
}

async function mailpitSubjects(): Promise<string[]> {
  const base = process.env.MAILPIT_URL;
  if (!base) return [];
  const res = await fetch(`${base}/api/v1/messages?limit=200`);
  const json = (await res.json()) as { messages: Array<{ Subject: string }> };
  return json.messages.map((m) => m.Subject);
}

/** Con la firma con código encendida (private.signature_settings), lo pide, lo lee del buzón local y lo escribe. */
async function fillSignatureCode(page: Page) {
  const button = page.getByRole("button", { name: /código/ });
  if (!(await button.isVisible())) return;
  const codes = async () => (await mailpitSubjects()).filter((s) => s.includes("código para firmar"));
  const before = (await codes()).length;
  await button.click();
  await expect.poll(async () => (await codes()).length).toBeGreaterThan(before);
  await page.getByLabel("Código de 6 cifras").fill((await codes())[0].slice(0, 6));
}

test.describe("contrato firmado en Hommie", () => {
  requireSupabase();

  test("el casero lo prepara, firman los dos y la estancia queda confirmada", async ({ browser }, info) => {
    test.skip(info.project.name === "movil", "Un navegador basta para el circuito completo.");
    test.slow();
    const suffix = Math.random().toString(36).slice(2, 7);
    const guestName = `Lara ${suffix}`;
    const guestLegal = `Lara ${suffix} Pérez Gómez`;
    const guest = await newUser(browser, guestName);

    await guest.goto(await ownRoomCopy(suffix));
    await guest.getByLabel(/Escribe a Diego/).fill("Hola Diego, soy estudiante y me interesa la habitación para todo el curso.");
    await guest.getByRole("button", { name: "Me interesa" }).click();
    await expect(guest).toHaveURL(/\/mensajes\/[0-9a-f-]{36}$/);
    const conversation = guest.url();
    await expect(guest.getByText(/el anunciante podrá enviarte el contrato/)).toHaveCount(0);

    const host = await login(browser, "diego@convivo.test");
    await host.goto(conversation);
    await host.getByRole("button", { name: "Aceptar interés" }).click();
    await expect(host.getByText(/Interés\s+aceptado/)).toBeVisible();
    await host.reload();
    await host.getByRole("button", { name: "Preparar contrato" }).click();
    await expect(host).toHaveURL(/\/contratos\/[0-9a-f-]{36}$/);
    const contractUrl = host.url();
    // RDL 29/2026: A Coruña está en zona tensionada; al preparar el contrato solo se avisa.
    await expect(host.getByTestId("tensioned-zone-notice")).toHaveText(/declarada tensionada.*antes de enviar el contrato/);

    // Viene rellenado desde el anuncio; el casero completa los nombres legales.
    await expect(host.getByLabel("Renta (€/mes)")).toHaveValue("330");
    await host.getByLabel(/Tu nombre y apellidos/).fill("Diego Fernández Castro");
    await host.getByLabel(/Nombre y apellidos de la parte arrendataria/).fill(guestLegal);
    // Auditoría legal: certificado energético y, en zona tensionada, última renta e índice.
    await host.getByLabel("Consumo de energía").selectOption("E");
    await host.getByLabel("Emisiones").selectOption("D");
    await host.getByLabel(/Renta anterior/).fill("320");
    await host.getByLabel("Índice de referencia de precios").fill("Entre 280 y 340 euros al mes");
    const preview = host.getByRole("region", { name: "Vista previa" });
    await expect(preview.getByText(guestLegal).first()).toBeVisible();

    // RDL 29/2026: temporal solo con causa; sin ella, la app propone hacerlo como vivienda habitual.
    await host.getByLabel("Tipo de contrato").selectOption({ label: "Vivienda temporal" });
    await host.getByLabel("Causa", { exact: true }).selectOption("");
    await expect(host.getByText(/Sin una causa concreta no se puede hacer un contrato temporal/)).toBeVisible();
    // Sin documento: el casero solo marca que ha recibido y comprobado el justificante.
    await expect(host.getByLabel("He recibido y comprobado el justificante de la causa")).toBeVisible();
    await expect(host.getByLabel("Elegir el documento")).toHaveCount(0);
    await host.getByRole("button", { name: "Hacerlo como vivienda habitual" }).click();
    await expect(host.getByLabel("Tipo de contrato")).toHaveValue("habitual");
    await expect(preview.getByText("CONTRATO DE ARRENDAMIENTO DE HABITACIÓN COMO VIVIENDA HABITUAL")).toBeVisible();
    await expect(
      preview.getByText("Este contrato se rige por la LAU, por lo pactado por las partes dentro de sus límites y, supletoriamente, por el Código Civil."),
    ).toBeVisible();
    await expect(preview.getByText(/se recomienda el burofax/)).toBeVisible();
    await expect(preview.getByText(/\[Revisar/)).toHaveCount(0);

    // Fianza fija de una mensualidad; garantía adicional aparte, con tope de dos mensualidades en habitual.
    await expect(host.getByTestId("deposit-fixed")).toContainText("Una mensualidad: 330");
    await host.getByLabel(/Garantía adicional/).fill("700");
    await expect(host.getByText(/no puede pasar de dos mensualidades/)).toBeVisible();
    await expect(host.getByRole("button", { name: "Enviar para firmar" })).toBeDisabled();
    await host.getByLabel(/Garantía adicional/).fill("300");
    await expect(preview.getByText(/300\s€ como garantía adicional/)).toBeVisible();

    // Los datos del casero (DNI/NIE con letra de control, domicilio y email).
    await host.getByLabel("DNI o NIE").fill("12345678A");
    await expect(host.getByText(/Escribe un DNI .* válido/)).toBeVisible();
    await host.getByLabel("DNI o NIE").fill("12345678Z");
    await host.getByLabel("Domicilio a efectos de notificaciones").fill("Rúa Nova 3, 1º, 15008 A Coruña");
    await expect(preview.getByText(/con DNI\/NIE 12345678Z/)).toBeVisible();
    // Sin los datos del inquilino no se puede enviar.
    await expect(host.getByTestId("send-blockers")).toContainText(`Falta que ${guestName} complete sus datos`);
    await expect(host.getByRole("button", { name: "Enviar para firmar" })).toBeDisabled();
    await host.getByRole("button", { name: "Guardar borrador" }).click();
    await expect(host.getByText("Borrador guardado.")).toBeVisible();

    // El inquilino recibe el aviso y completa sus datos en el contrato.
    await guest.goto("/avisos");
    await guest.getByTestId("avisos-pendientes").getByRole("link", { name: /Completa tus datos para el contrato/ }).click();
    await expect(guest).toHaveURL(contractUrl);
    await guest.getByLabel("DNI o NIE").fill("X1234567L");
    await guest.getByLabel("Domicilio a efectos de notificaciones").fill("Calle Mayor 5, 3º A, 28013 Madrid");
    await guest.getByRole("button", { name: "Guardar mis datos" }).click();
    await expect(guest.getByText("Tus datos están guardados.")).toBeVisible();

    await host.reload();
    await expect(host.getByTestId("tenant-details-status")).toContainText("ya ha completado sus datos");
    await expect(preview.getByText(/con DNI\/NIE X1234567L/)).toBeVisible();
    await host.getByRole("button", { name: "Enviar para firmar" }).click();
    await expect(host.getByText("Pendiente de firma").first()).toBeVisible();
    await expect.poll(mailpitSubjects).toContainEqual(expect.stringContaining("te ha enviado un contrato para firmar"));
    // El DNI/NIE entra en el texto que se firma (lo cubre la huella) y no hay línea en blanco.
    await expect(host.getByText(/X1234567L/).first()).toBeVisible();
    await expect(host.getByText(/_{5,}/)).toHaveCount(0);

    // Auditoría I1: el inquilino se entera por el contador de avisos y llega al contrato desde el aviso.
    await guest.goto("/");
    // Dos: el contrato por firmar y la novedad de que aceptaron su interés (aún sin volver al chat).
    await expect(guest.getByTestId("avisos-contador")).toHaveText(/^2/);
    await guest.getByRole("link", { name: /^Avisos/ }).first().click();
    await expect(guest).toHaveURL(/\/avisos$/);
    const todo = guest.getByTestId("avisos-pendientes");
    await expect(todo.getByRole("link")).toHaveCount(1);
    await todo.getByRole("link", { name: /Tienes un contrato para firmar/ }).click();
    await expect(guest).toHaveURL(contractUrl);
    // Abrirlo no lo da por atendido: sigue contando hasta que firme.
    await expect(guest.getByTestId("avisos-contador")).toHaveText(/^2/);

    // El inquilino lo ve desde el chat y firma.
    await guest.goto(conversation);
    await guest.getByRole("link", { name: "Ver contrato" }).click();
    await expect(guest).toHaveURL(contractUrl);
    await guest.getByLabel("Escribe tu nombre completo").fill("Lara Otra");
    await guest.getByLabel(/He leído el contrato completo/).check();
    await fillSignatureCode(guest);
    await guest.getByRole("button", { name: "Firmar" }).click();
    await expect(guest.getByRole("alert").filter({ hasText: "tal como aparece en el contrato" })).toBeVisible();
    await guest.getByLabel("Escribe tu nombre completo").fill(guestLegal.toLowerCase());
    await guest.getByRole("button", { name: "Firmar" }).click();
    await expect(guest.getByText("Ya has firmado. Falta que firme la otra parte.")).toBeVisible();
    // Firmado por su parte: el aviso deja de pedir acción y el contador desaparece.
    await guest.goto("/avisos");
    await expect(guest.getByText("No tienes nada pendiente.", { exact: false })).toBeVisible();
    await expect(guest.getByTestId("avisos-contador")).toHaveCount(0);
    await expect(guest.getByRole("heading", { name: "Anteriores" })).toBeVisible();

    // Firma el casero: contrato cerrado y estancia activa.
    await host.reload();
    await host.getByLabel("Escribe tu nombre completo").fill("Diego Fernández Castro");
    await fillSignatureCode(host);
    await host.getByLabel(/He leído el contrato completo/).check();
    await host.getByRole("button", { name: "Firmar" }).click();
    await expect(host.getByText("Firmado por las dos partes.")).toBeVisible();
    await expect(host.getByRole("button", { name: /Descargar o imprimir/ })).toBeVisible();
    await expect.poll(mailpitSubjects).toContainEqual(expect.stringContaining("Contrato firmado"));

    // Acta de salida: la redacta el casero y la firman los dos.
    await host.goto(`${contractUrl}/acta`);
    // El contrato empieza en unas semanas: la salida, después.
    await host.getByLabel("Fecha de entrega de las llaves").fill(new Date(Date.now() + 45 * 86_400_000).toISOString().slice(0, 10));
    await host.getByLabel("Estado de la vivienda").fill("Habitación y zonas comunes sin daños salvo el desgaste normal.");
    await host.getByRole("button", { name: "Guardar el acta" }).click();
    await host.getByLabel("Para firmar, escribe tu nombre completo").fill("Diego Fernández Castro");
    await host.getByRole("button", { name: "Firmar el acta" }).click();
    await expect(host.getByText("Ya has firmado. Falta que firme la otra parte.")).toBeVisible();
    await guest.goto(`${contractUrl}/acta`);
    await guest.getByLabel("Para firmar, escribe tu nombre completo").fill(guestLegal);
    await guest.getByRole("button", { name: "Firmar el acta" }).click();
    await expect(guest.getByRole("button", { name: /Descargar o imprimir/ })).toBeVisible();
    await host.goto(contractUrl);

    // Resguardo de la fianza con una foto del iPhone (HEIC): se convierte sola al anotarlo.
    await host.getByLabel("Fecha del depósito").fill(new Date().toISOString().slice(0, 10));
    await host.getByLabel("Número de resguardo").fill("IGVS-2026-0001");
    await host.getByLabel(/Resguardo \(opcional\)/).setInputFiles(HEIC);
    await host.getByRole("button", { name: "Anotar el depósito" }).click();
    await expect(host.getByText(/Depositada el/)).toBeVisible();
    await expect(host.getByRole("link", { name: "Ver mi resguardo" })).toBeVisible();

    // Ayuda con la fianza: solo el casero, plegada (A Coruña → versión de Galicia).
    const help = host.getByTestId("deposit-help");
    await expect(help.getByText(/Instituto Galego da Vivenda e Solo/)).toBeHidden();
    await help.getByText("¿Ayuda con la fianza?").click();
    await expect(help.getByText(/gratuito y no genera intereses/)).toBeVisible();
    // Aviso general del IGVS: obligación del casero, un mes desde el contrato, enlace y «Hommie no lo hace».
    await expect(help.getByText(/obligación de la parte arrendadora, en el plazo de un mes desde la firma/)).toBeVisible();
    await expect(help.getByText(/Hommie no hace este trámite por ti/)).toBeVisible();
    await expect(help.getByText(/fianza es de una mensualidad/)).toBeVisible();
    await expect(help.getByText(/No se puede exigir al inquilino un seguro de impago/)).toBeVisible();
    await expect(help.getByText(/La fianza de una habitación también se deposita en el IGVS/)).toBeVisible();
    await expect(help.getByText(/consulta el organismo de vivienda/)).toBeVisible();
    await guest.goto(contractUrl);
    await expect(guest.getByTestId("deposit-help")).toHaveCount(0);
    await expect(guest.getByText("¿Ayuda con la fianza?")).toHaveCount(0);

    // Inventario de entrada: el inquilino añade un elemento con foto y confirma; luego el casero.
    await guest.goto(contractUrl);
    await guest.getByRole("link", { name: "Inventario de entrada" }).click();
    await guest.getByRole("button", { name: "Empezar el inventario" }).click();
    await guest.getByLabel("Zona").fill("Habitación");
    await guest.getByLabel("Elemento", { exact: true }).fill("Colchón");
    await guest.getByLabel("Estado").selectOption("good");
    // Dos fotos: una normal y una del iPhone (HEIC), que se convierte sola.
    await guest.getByLabel(/Fotos/).setInputFiles(["tests/e2e/fixtures/piso.png", HEIC]);
    await expect(guest.getByAltText("Foto 1 sin guardar")).toBeVisible();
    await expect(guest.getByAltText("Foto 2 sin guardar")).toBeVisible();
    await guest.getByRole("button", { name: "Añadir al inventario" }).click();
    await expect(guest.getByAltText("Colchón, foto 1")).toBeVisible();
    const heicPhoto = guest.getByAltText("Colchón, foto 2");
    await expect(heicPhoto).toBeVisible();
    await expect.poll(() => heicPhoto.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await guest.getByRole("button", { name: /Confirmo que el inventario es correcto/ }).click();
    await expect(guest.getByText("Ya lo has confirmado.")).toBeVisible();
    await expect.poll(mailpitSubjects).toContainEqual(expect.stringContaining("inventario de entrada por revisar"));

    await host.goto(`${contractUrl}/inventario/entrada`);
    await expect(host.getByAltText("Colchón, foto 1")).toBeVisible();
    await host.getByRole("button", { name: /Confirmo que el inventario es correcto/ }).click();
    await expect(host.getByText(/Confirmado por las dos partes el/)).toBeVisible();
    await expect(host.getByRole("button", { name: "Quitar" })).toHaveCount(0);
    await expect(host.getByRole("button", { name: "Añadir al inventario" })).toHaveCount(0);

    // Salida: se copian los elementos de la entrada y se compara.
    await host.goto(`${contractUrl}/inventario/salida`);
    await host.getByRole("button", { name: "Empezar el inventario" }).click();
    await host.getByRole("button", { name: /Copiar los elementos del inventario de entrada/ }).click();
    await expect(host.getByText("A la entrada: Buen estado")).toBeVisible();

    // Auditoría B1 e I5. El inquilino abre el inventario de salida y lo deja abierto…
    await guest.goto(`${contractUrl}/inventario/salida`);
    await expect(guest.getByText("A la entrada: Buen estado")).toBeVisible();
    // …y el casero corrige el colchón a «dañado» sin quitarlo (se conserva la comparación con la entrada).
    await host.getByRole("button", { name: "Corregir Colchón" }).click();
    const edit = host.getByRole("form", { name: "Corregir Colchón" });
    await edit.getByLabel("Estado").selectOption("damaged");
    await edit.getByLabel(/Notas/).fill("Mancha grande y un muelle roto");
    await edit.getByRole("button", { name: "Guardar la corrección" }).click();
    await expect(host.getByText("A la entrada: Buen estado · daño nuevo")).toBeVisible();
    await expect(host.getByText("Mancha grande y un muelle roto")).toBeVisible();

    // El inquilino confirma SIN recargar: no se guarda, se le avisa y se le enseña lo nuevo.
    await guest.getByRole("button", { name: /Confirmo que el inventario es correcto/ }).click();
    await expect(guest.getByTestId("inventory-changed")).toContainText("tu confirmación no se ha guardado");
    await expect(guest.getByText("Corregido desde que lo abriste")).toBeVisible();
    await expect(guest.getByText("A la entrada: Buen estado · daño nuevo")).toBeVisible();
    await expect(guest.getByText("Todavía no lo has confirmado.")).toBeVisible();
    await host.reload();
    await expect(host.getByText(/todavía no lo ha confirmado/)).toBeVisible();
    // Ahora que lo ha visto, sí puede confirmar; después el casero, y queda bloqueado.
    await guest.getByRole("button", { name: /Confirmo que el inventario es correcto/ }).click();
    await expect(guest.getByText("Ya lo has confirmado.")).toBeVisible();
    await host.reload();
    await host.getByRole("button", { name: /Confirmo que el inventario es correcto/ }).click();
    await expect(host.getByText(/Confirmado por las dos partes el/)).toBeVisible();

    // Auditoría B2: los céntimos se ven exactos en la liquidación, en el resumen y en el aviso.
    await host.goto(`${contractUrl}/fianza/liquidacion`);
    await host.getByRole("button", { name: "Abrir la liquidación" }).click();
    await host.getByLabel("Concepto").fill("Limpieza final");
    await host.getByLabel("Importe en €").fill("12,50");
    await host.getByRole("button", { name: "Añadir la partida" }).click();
    await expect(host.getByTestId("settlement-totals")).toContainText("Total de descuentos: 12,50");
    await expect(host.getByTestId("settlement-totals")).not.toContainText("13");
    await host.getByRole("button", { name: "Enviar al inquilino" }).click();
    await expect(host.getByText("Enviada", { exact: true }).first()).toBeVisible();
    await host.goto(`${contractUrl}/fianza/liquidacion/resumen`);
    await expect(host.getByText(/Limpieza final · 12,50\s€/)).toBeVisible();
    await guest.goto("/avisos");
    await expect(guest.getByTestId("avisos-pendientes").getByText(/1 partida por un total de 12,50 €/)).toBeVisible();

    await guest.goto("/mis-estancias");
    await expect(guest.getByText("Activa", { exact: true })).toBeVisible();
    await guest.goto("/contratos");
    await expect(guest.getByText("Firmado", { exact: true })).toBeVisible();

    // Al firmar, el anuncio se pausa solo: quien lo alquila no pierde la conversación ni el título.
    await expect(guest.getByText(`Habitación para firmar ${suffix}`)).toBeVisible();
    await guest.goto(conversation);
    await expect(guest.getByRole("link", { name: `Habitación para firmar ${suffix}` })).toBeVisible();
    await expect(guest.getByRole("textbox", { name: /mensaje/i })).toBeVisible();
  });

  test("contrato temporal (RDL 29/2026): causa sin documento, con justificante entregado al casero", async ({ browser }, info) => {
    test.skip(info.project.name === "movil", "Un navegador basta.");
    const suffix = Math.random().toString(36).slice(2, 7);
    const guestName = `Uxía ${suffix}`;
    const guest = await newUser(browser, guestName);
    // Habitación junto al campus de Lugo, por curso (de Ana): vivienda temporal por estudios.
    await guest.goto("/anuncios/b0000000-0000-4000-8000-000000000002");
    await expect(guest.getByRole("list", { name: "Sobre el anuncio" }).getByText("Alquiler temporal por estudios")).toBeVisible();
    await guest.getByLabel(/Escribe a Ana/).fill("Hola Ana, empiezo un máster en el campus de Lugo y me interesa la habitación.");
    await guest.getByRole("button", { name: "Me interesa" }).click();
    await expect(guest).toHaveURL(/\/mensajes\/[0-9a-f-]{36}$/);
    const conversation = guest.url();

    const host = await login(browser, "ana@convivo.test");
    await host.goto(conversation);
    await host.getByRole("button", { name: "Aceptar interés" }).click();
    await expect(host.getByText(/Interés\s+aceptado/)).toBeVisible();
    await host.reload();
    await host.getByRole("button", { name: "Preparar contrato" }).click();
    await expect(host).toHaveURL(/\/contratos\/[0-9a-f-]{36}$/);
    const contractUrl = host.url();

    // En Lugo no hay aviso de zona tensionada.
    await expect(host.getByTestId("tensioned-zone-notice")).toHaveCount(0);
    // Viene como temporal y con la causa del anuncio; no hay ningún documento que subir ni detalle que escribir.
    await expect(host.getByLabel("Tipo de contrato")).toHaveValue("seasonal");
    await expect(host.getByLabel("Causa", { exact: true })).toHaveValue("studies");
    await expect(host.getByLabel("Cuál es la causa")).toHaveCount(0);
    await expect(host.getByLabel("Elegir el documento")).toHaveCount(0);
    await host.getByLabel(/Tu nombre y apellidos/).fill("Ana Varela Souto");
    await host.getByLabel(/Nombre y apellidos de la parte arrendataria/).fill(`${guestName} Rey Pena`);
    await host.getByLabel("Consumo de energía").selectOption("E");
    await host.getByLabel("Emisiones").selectOption("D");
    await host.getByLabel("DNI o NIE").fill("Y1234567X");
    await host.getByLabel("Domicilio a efectos de notificaciones").fill("Rúa Nova 10, 2º, 27001 Lugo");
    await host.getByRole("button", { name: "Guardar borrador" }).click();
    await expect(host.getByText("Borrador guardado.")).toBeVisible();

    // La inquilina completa sus datos y ve qué justificante dar al casero (fuera de Hommie, sin diagnóstico).
    await guest.goto(contractUrl);
    await expect(guest.getByTestId("cause-proof-tenant")).toHaveText(/justificante de citas o de asistencia.*sin diagnóstico.*No lo subas a Hommie/);
    await expect(guest.getByLabel("Elegir el documento")).toHaveCount(0);
    await guest.getByLabel("DNI o NIE").fill("12345678Z");
    await guest.getByLabel("Domicilio a efectos de notificaciones").fill("Calle Mayor 5, 3º A, 28013 Madrid");
    await guest.getByRole("button", { name: "Guardar mis datos" }).click();
    await expect(guest.getByText("Tus datos están guardados.")).toBeVisible();

    await host.reload();
    const preview = host.getByRole("region", { name: "Vista previa" });
    await expect(preview.getByText("CONTRATO DE ARRENDAMIENTO DE HABITACIÓN COMO VIVIENDA TEMPORAL")).toBeVisible();
    await expect(preview.getByText("Causa: estudios en Lugo; acreditada con justificante entregado al arrendador.")).toBeVisible();
    await expect(preview.getByText(/SHA-256\) del documento/)).toHaveCount(0);
    // Sin la casilla del justificante no se envía.
    await expect(host.getByTestId("send-blockers")).toContainText("He recibido y comprobado el justificante de la causa");
    await expect(host.getByRole("button", { name: "Enviar para firmar" })).toBeDisabled();
    // Garantía adicional: en temporal, como mucho una mensualidad.
    await host.getByLabel(/Garantía adicional/).fill("400");
    await expect(host.getByText(/no puede pasar de una mensualidad/)).toBeVisible();
    await host.getByLabel(/Garantía adicional/).fill("");
    await host.getByLabel("He recibido y comprobado el justificante de la causa").check();
    await expect(host.getByTestId("send-blockers")).toHaveCount(0);
    await host.getByRole("button", { name: "Enviar para firmar" }).click();
    await expect(host.getByText("Pendiente de firma").first()).toBeVisible();
    // Queda constancia de la casilla, no de ningún documento.
    await expect(host.getByRole("region", { name: "Registro de firmas" })).toContainText(
      "Justificante de la causa: la parte arrendadora marcó que lo había recibido y comprobado",
    );

    // Ayuda con la fianza del casero: aviso general del IGVS, con el trámite, y el del temporal; sin importe a depositar.
    const help = host.getByTestId("deposit-help");
    await help.getByText("¿Ayuda con la fianza?").click();
    await expect(help.getByText(/obligación de la parte arrendadora, en el plazo de un mes desde la firma del contrato\. Hommie no hace este trámite por ti/)).toBeVisible();
    await expect(help.getByText(/el importe a depositar puede no coincidir con la fianza del contrato/)).toBeVisible();
    await expect(help.getByRole("link", { name: "Trámite en el IGVS" })).toBeVisible();
    await expect(help.getByRole("heading", { name: "Fianza en Galicia" })).toBeVisible();
  });

  test("fuera de Galicia no hay contrato de habitación: aviso claro, y la estancia sigue en el chat", async ({ browser }, info) => {
    test.skip(info.project.name === "movil", "Un navegador basta.");
    const guest = await newUser(browser, `Mar ${Math.random().toString(36).slice(2, 7)}`);
    // Habitación en Chamberí (Madrid), de Farid.
    await guest.goto("/anuncios/b0000000-0000-4000-8000-000000000008");
    await guest.getByLabel(/Escribe a Farid/).fill("Hola Farid, trabajo cerca y me interesa mucho la habitación de Chamberí.");
    await guest.getByRole("button", { name: "Me interesa" }).click();
    await expect(guest).toHaveURL(/\/mensajes\/[0-9a-f-]{36}$/);
    const conversation = guest.url();

    const host = await login(browser, "farid@convivo.test");
    await host.goto(conversation);
    await host.getByRole("button", { name: "Aceptar interés" }).click();
    await expect(host.getByText(/Interés\s+aceptado/)).toBeVisible();
    await host.reload();
    const section = host.getByRole("region", { name: "Contrato" });
    await expect(section.getByText(/todavía no está disponible fuera de Galicia/)).toBeVisible();
    await expect(section.getByText(/las reseñas funcionan igual/)).toBeVisible();
    await expect(host.getByRole("button", { name: "Preparar contrato" })).toHaveCount(0);
    // La estancia se puede proponer igualmente desde el chat.
    await expect(host.getByRole("heading", { name: "Estancia", exact: true })).toBeVisible();
  });

  test("piso entero: el casero añade a otro inquilino, escribe sus datos y firma antes que el principal", async ({ browser }, info) => {
    test.skip(info.project.name === "movil", "Un navegador basta para el circuito completo.");
    test.slow();
    const suffix = Math.random().toString(36).slice(2, 7);
    const listing = await ownRoomCopy(suffix, true);
    const lead = await newUser(browser, `Lola ${suffix}`);
    const second = await newUser(browser, `Saul ${suffix}`);
    const host = await login(browser, "diego@convivo.test");
    let leadConversation = "";
    for (const page of [lead, second]) {
      await page.goto(listing);
      await page.getByLabel(/Escribe a Diego/).fill("Hola Diego, queremos alquilar el piso entero entre dos personas.");
      await page.getByRole("button", { name: "Me interesa" }).click();
      await expect(page).toHaveURL(/\/mensajes\/[0-9a-f-]{36}$/);
      leadConversation ||= page.url();
      await host.goto(page.url());
      await host.getByRole("button", { name: "Aceptar interés" }).click();
      await expect(host.getByText(/Interés\s+aceptado/)).toBeVisible();
    }

    await host.goto(leadConversation);
    await host.getByRole("button", { name: "Preparar contrato" }).click();
    await expect(host).toHaveURL(/\/contratos\/[0-9a-f-]{36}$/);
    const contractUrl = host.url();
    await host.getByRole("combobox", { name: "Persona" }).selectOption({ label: `Saul ${suffix}` });
    await host.getByRole("button", { name: "Añadir inquilino" }).click();
    await expect(host.getByText("faltan sus datos")).toBeVisible();

    await lead.goto(contractUrl);
    await lead.getByLabel("DNI o NIE").fill("12345678Z");
    await lead.getByLabel("Domicilio a efectos de notificaciones").fill("Calle Mayor 5, 3º A, 28013 Madrid");
    await lead.getByRole("button", { name: /Guardar/ }).click();
    await expect(lead.getByText("Tus datos están guardados.")).toBeVisible();
    await second.goto(contractUrl);
    await second.getByLabel("Nombre y apellidos").fill(`Saul ${suffix} Vila Rey`);
    await second.getByLabel("DNI o NIE").fill("00000000T");
    await second.getByLabel("Domicilio a efectos de notificaciones").fill("Rúa Nova 8, 2º B, 27001 Lugo");
    await second.getByRole("button", { name: "Guardar mis datos" }).click();
    await expect(second.getByText("Tus datos están guardados.")).toBeVisible();

    await host.reload();
    await host.getByLabel(/Tu nombre y apellidos/).fill("Diego Fernández Castro");
    await host.getByLabel(/Nombre y apellidos de la parte arrendataria/).fill(`Lola ${suffix} Sanz Gil`);
    await host.getByLabel("DNI o NIE").fill("87654321X");
    await host.getByLabel("Domicilio a efectos de notificaciones").fill("Praza Maior 2, 1º, 27001 Lugo");
    const kind = host.getByLabel("Tipo de contrato");
    await host.getByLabel("Consumo de energía").selectOption("exempt");
    await host.getByLabel("Emisiones").selectOption("exempt");
    await host.getByLabel(/Renta anterior/).fill("0");
    await host.getByLabel("Índice de referencia de precios").fill("Entre 280 y 340 euros al mes");
    await kind.selectOption({ label: "Vivienda habitual" });
    await expect(host.getByRole("region", { name: "Vista previa" }).getByText(`Saul ${suffix} Vila Rey`).first()).toBeVisible();
    await host.getByRole("button", { name: "Enviar para firmar" }).click();
    await expect(host.getByText(`Antes tienen que firmar: Saul ${suffix}.`)).toBeVisible();

    await second.goto(contractUrl);
    await second.getByLabel("Escribe tu nombre completo").fill(`Saul ${suffix} Vila Rey`);
    await second.getByLabel(/He leído el contrato completo/).check();
    await fillSignatureCode(second);
    await second.getByRole("button", { name: "Firmar" }).click();
    await expect(second.getByText("Ya has firmado.", { exact: false })).toBeVisible();

    await lead.goto(contractUrl);
    await lead.getByLabel("Escribe tu nombre completo").fill(`Lola ${suffix} Sanz Gil`);
    await lead.getByLabel(/He leído el contrato completo/).check();
    await fillSignatureCode(lead);
    await lead.getByRole("button", { name: "Firmar" }).click();
    await expect(lead.getByText("Ya has firmado.", { exact: false })).toBeVisible();
    await host.reload();
    await host.getByLabel("Escribe tu nombre completo").fill("Diego Fernández Castro");
    await host.getByLabel(/He leído el contrato completo/).check();
    await fillSignatureCode(host);
    await host.getByRole("button", { name: "Firmar" }).click();
    await expect(host.getByText("Firmado por las dos partes.")).toBeVisible();
    await second.goto(contractUrl);
    await expect(second.getByText("Firmado por las dos partes.")).toBeVisible();
    await expect(second.getByRole("link", { name: "Acta de salida" })).toHaveCount(0);
  });
});
