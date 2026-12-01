import { expect, test, type Browser } from "@playwright/test";

import { expectLoggedIn, requireSupabase, uniqueEmail } from "./support";

// Habitación en Elviña (A Coruña) del seed, de Diego.
const LISTING = "/anuncios/b0000000-0000-4000-8000-000000000005";
// Foto real en formato HEIC (el del iPhone): Chromium no la abre por sí mismo, se convierte con libheif.
const HEIC = "tests/e2e/fixtures/foto-iphone.heic";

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

test.describe("contrato firmado en Hommie", () => {
  requireSupabase();

  test("el casero lo prepara, firman los dos y la estancia queda confirmada", async ({ browser }, info) => {
    test.skip(info.project.name === "movil", "Un navegador basta para el circuito completo.");
    const suffix = Math.random().toString(36).slice(2, 7);
    const guestName = `Lara ${suffix}`;
    const guestLegal = `Lara ${suffix} Pérez Gómez`;
    const guest = await newUser(browser, guestName);

    await guest.goto(LISTING);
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
    const preview = host.getByRole("region", { name: "Vista previa" });
    await expect(preview.getByText(guestLegal).first()).toBeVisible();

    // RDL 29/2026: temporal solo con causa; sin ella, la app propone hacerlo como vivienda habitual.
    await host.getByLabel("Tipo de contrato").selectOption({ label: "Vivienda temporal" });
    await host.getByLabel("Causa", { exact: true }).selectOption("");
    await expect(host.getByText(/Sin una causa concreta no se puede hacer un contrato temporal/)).toBeVisible();
    await expect(host.getByText("Documento que acredita la causa (Anexo I)")).toBeVisible();
    await host.getByRole("button", { name: "Hacerlo como vivienda habitual" }).click();
    await expect(host.getByLabel("Tipo de contrato")).toHaveValue("habitual");
    await expect(preview.getByText("CONTRATO DE ARRENDAMIENTO DE HABITACIÓN COMO VIVIENDA HABITUAL")).toBeVisible();
    await expect(preview.getByText(/sujeto a la Ley 29\/1994[\s\S]*en lo no previsto, al Código Civil/)).toBeVisible();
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
    await expect(guest.getByTestId("avisos-contador")).toHaveText(/^1/);
    await guest.getByRole("link", { name: /^Avisos/ }).first().click();
    await expect(guest).toHaveURL(/\/avisos$/);
    const todo = guest.getByTestId("avisos-pendientes");
    await expect(todo.getByRole("link")).toHaveCount(1);
    await todo.getByRole("link", { name: /Tienes un contrato para firmar/ }).click();
    await expect(guest).toHaveURL(contractUrl);
    // Abrirlo no lo da por atendido: sigue contando hasta que firme.
    await expect(guest.getByTestId("avisos-contador")).toHaveText(/^1/);

    // El inquilino lo ve desde el chat y firma.
    await guest.goto(conversation);
    await guest.getByRole("link", { name: "Ver contrato" }).click();
    await expect(guest).toHaveURL(contractUrl);
    await guest.getByLabel("Escribe tu nombre completo").fill("Lara Otra");
    await guest.getByLabel(/He leído el contrato completo/).check();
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
    await host.getByLabel(/He leído el contrato completo/).check();
    await host.getByRole("button", { name: "Firmar" }).click();
    await expect(host.getByText("Firmado por las dos partes.")).toBeVisible();
    await expect(host.getByRole("button", { name: /Descargar o imprimir/ })).toBeVisible();
    await expect.poll(mailpitSubjects).toContainEqual(expect.stringContaining("Contrato firmado"));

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
    await expect(help.getByText(/no lo hemos confirmado/)).toBeVisible();
    await expect(help.getByText(/fianza es de una mensualidad/)).toBeVisible();
    await expect(help.getByText(/No se puede exigir al inquilino un seguro de impago/)).toBeVisible();
    await expect(help.getByText(/no está claro si es obligatorio para habitaciones/)).toBeVisible();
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
  });

  test("contrato temporal (RDL 29/2026): causa concreta y documento adjunto como anexo privado", async ({ browser }, info) => {
    test.skip(info.project.name === "movil", "Un navegador basta.");
    const suffix = Math.random().toString(36).slice(2, 7);
    const guestName = `Uxía ${suffix}`;
    const guest = await newUser(browser, guestName);
    // Habitación junto al campus de Lugo, por curso (de Ana).
    await guest.goto("/anuncios/b0000000-0000-4000-8000-000000000002");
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
    // Por curso: viene como temporal y con la causa «Estudios»; falta el detalle y el documento.
    await expect(host.getByLabel("Tipo de contrato")).toHaveValue("seasonal");
    await expect(host.getByLabel("Causa", { exact: true })).toHaveValue("studies");
    await host.getByLabel(/Tu nombre y apellidos/).fill("Ana Varela Souto");
    await host.getByLabel(/Nombre y apellidos de la parte arrendataria/).fill(`${guestName} Rey Pena`);
    await host.getByLabel("La causa, en concreto").fill("Máster en la Universidade de Santiago, campus de Lugo, curso 2027/28");
    await host.getByLabel("DNI o NIE").fill("Y1234567X");
    await host.getByLabel("Domicilio a efectos de notificaciones").fill("Rúa Nova 10, 2º, 27001 Lugo");
    await expect(host.getByTestId("send-blockers")).toContainText("Falta el documento que acredita la causa");
    await host.getByRole("button", { name: "Guardar borrador" }).click();
    await expect(host.getByText("Borrador guardado.")).toBeVisible();

    // La inquilina completa sus datos y adjunta su matrícula (una foto, que se reduce en el navegador).
    await guest.goto(contractUrl);
    await guest.getByLabel("DNI o NIE").fill("12345678Z");
    await guest.getByLabel("Domicilio a efectos de notificaciones").fill("Calle Mayor 5, 3º A, 28013 Madrid");
    await guest.getByRole("button", { name: "Guardar mis datos" }).click();
    await expect(guest.getByText("Tus datos están guardados.")).toBeVisible();
    await guest.getByLabel("Elegir el documento").setInputFiles("tests/e2e/fixtures/piso.png");
    await guest.getByRole("button", { name: "Adjuntar el documento" }).click();
    await expect(guest.getByRole("link", { name: "Ver el documento" })).toBeVisible();

    await host.reload();
    const preview = host.getByRole("region", { name: "Vista previa" });
    await expect(preview.getByText("CONTRATO DE ARRENDAMIENTO DE HABITACIÓN COMO VIVIENDA TEMPORAL")).toBeVisible();
    await expect(preview.getByText(/causa: Estudios\. En concreto: Máster/)).toBeVisible();
    await expect(preview.getByText(/Huella digital \(SHA-256\) del documento: [0-9a-f]{64}/)).toBeVisible();
    await expect(host.getByRole("link", { name: "Ver el documento" })).toBeVisible();
    // Garantía adicional: en temporal, como mucho una mensualidad.
    await host.getByLabel(/Garantía adicional/).fill("400");
    await expect(host.getByText(/no puede pasar de una mensualidad/)).toBeVisible();
    await host.getByLabel(/Garantía adicional/).fill("");
    await host.getByRole("button", { name: "Enviar para firmar" }).click();
    await expect(host.getByText("Pendiente de firma").first()).toBeVisible();

    // Enviado: las dos partes ven el anexo; ya no se puede cambiar.
    await guest.reload();
    await expect(guest.getByTestId("contract-annex").getByRole("link", { name: "Ver el documento" })).toBeVisible();
    await expect(guest.getByRole("button", { name: "Cambiar el documento" })).toHaveCount(0);
    // Ayuda con la fianza del casero: avisos del IGVS para temporal y habitación, sin importe a depositar.
    await host.reload();
    const help = host.getByTestId("deposit-help");
    await help.getByText("¿Ayuda con la fianza?").click();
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
});
