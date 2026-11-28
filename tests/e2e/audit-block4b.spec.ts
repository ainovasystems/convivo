import { createClient } from "@supabase/supabase-js";
import { expect, test, type Browser, type Page } from "@playwright/test";

import { requireSupabase, uniqueEmail } from "./support";

/**
 * Arreglos de la auditoría 4B: denunciar y bloquear en el chat (menor 17),
 * rechazo definitivo (duda 1), estancia registrada con fechas pasadas y su
 * espera de 7 días (dudas 2 y 3), estancia sin cerrar (menor 18) y aviso al
 * autor de una ocultación cautelar (duda 5).
 */

const DIEGO = "a0000000-0000-4000-8000-000000000004";
const ELVINA_ROOM = "b0000000-0000-4000-8000-000000000005";
const LISTING = `/anuncios/${ELVINA_ROOM}`;
const DAY = 86_400_000;
const iso = (offsetDays: number) => new Date(Date.now() + offsetDays * DAY).toISOString();
const day = (offsetDays: number) => iso(offsetDays).slice(0, 10);

/** Cliente service_role SOLO para preparar datos de prueba y mirar el resultado. */
function adminClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
}

async function mailpitSubjects(): Promise<string[]> {
  const res = await fetch(`${process.env.MAILPIT_URL}/api/v1/messages?limit=200`);
  const json = (await res.json()) as { messages: Array<{ Subject: string }> };
  return json.messages.map((m) => m.Subject);
}

async function login(browser: Browser, email: string) {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/entrar");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Contraseña", { exact: true }).fill("convivo-dev-1234");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("button", { name: "Salir" })).toBeVisible();
  return page;
}

async function register(browser: Browser, name: string) {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/registro");
  await page.getByLabel("Nombre").fill(name);
  await page.getByLabel("Email").fill(uniqueEmail("4b"));
  await page.getByLabel("Contraseña", { exact: true }).fill("contraseña-segura-123");
  await page.getByLabel("Tengo 18 años o más.").check();
  await page.getByLabel(/Acepto las condiciones/).check();
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page).toHaveURL(/\/perfil\/editar/);
  return page;
}

/** El inquilino muestra interés en la habitación de Diego; devuelve la URL de la conversación. */
async function expressInterest(guest: Page, tag: string) {
  await guest.goto(LISTING);
  await guest.getByLabel(/Escribe a Diego/).fill(`Hola Diego, busco habitación en Elviña para este curso. (${tag})`);
  await guest.getByRole("button", { name: "Me interesa" }).click();
  await expect(guest).toHaveURL(/\/mensajes\/[0-9a-f-]{36}$/);
  return guest.url();
}

/** Acepta el siguiente diálogo del navegador y devuelve su texto. */
function acceptNextDialog(page: Page) {
  return new Promise<string>((resolve) => {
    page.once("dialog", (d) => {
      const message = d.message();
      void d.accept().then(() => resolve(message));
    });
  });
}

test.describe("chat: denunciar y bloquear (menor 17)", () => {
  requireSupabase();
  test.skip(() => !process.env.SUPABASE_SERVICE_ROLE_KEY);

  test("denuncia que llega a moderación, bloqueo silencioso que cierra la conversación y se deshace desde la cuenta", async ({ browser }) => {
    test.setTimeout(120_000);
    const tag = Math.random().toString(36).slice(2, 8);
    const guest = await register(browser, `Olalla ${tag}`);
    const conversationUrl = await expressInterest(guest, tag);
    await guest.waitForLoadState("networkidle");

    // El aviso del chat ya no promete algo que no existe: dice dónde denunciar.
    await expect(guest.getByRole("note").filter({ hasText: "denúncialo con «Denunciar»" })).toBeVisible();

    // --- Denunciar: sin motivo ni explicación no se envía; completa, sí.
    const safety = guest.getByRole("region", { name: "Denunciar o bloquear" });
    await safety.getByText("Denunciar", { exact: true }).click();
    await safety.getByRole("button", { name: "Enviar denuncia" }).click();
    await expect(safety.locator("#chat-report-reason-error")).toHaveText("Elige un motivo");
    await safety.getByLabel("Motivo").selectOption("fraud");
    const details = `Me pide una transferencia antes de enseñarme el piso (${tag}).`;
    await safety.getByLabel("¿Qué ha pasado?").fill(details);
    await safety.getByRole("button", { name: "Enviar denuncia" }).click();
    await expect(safety.getByRole("status").filter({ hasText: "Denuncia enviada" })).toBeVisible();

    // Es la denuncia interna de siempre: abierta, contra Diego y con el contexto del chat.
    const admin = adminClient();
    const reports = async () =>
      (await admin.from("reports").select("status, reason, target_user_id, details").like("details", `%${tag}%`)).data ?? [];
    await expect.poll(async () => (await reports()).length).toBe(1);
    expect((await reports())[0]).toMatchObject({ status: "open", reason: "fraud", target_user_id: DIEGO });
    expect((await reports())[0].details).toContain("[Desde el chat sobre «");

    // --- Bloquear: pide confirmación, cierra la conversación y dice cómo deshacerlo.
    const dialog = acceptNextDialog(guest);
    await safety.getByRole("button", { name: "Bloquear" }).click();
    expect(await dialog).toMatch(/No se le avisa/);
    await expect(guest.getByTestId("blocked-by-me")).toContainText("Has bloqueado a Diego Fernández");
    await expect(guest.getByTestId("conversation-closed")).toBeVisible();
    await expect(guest.getByLabel("Escribe un mensaje")).toHaveCount(0);
    await expect(safety.getByRole("button", { name: "Bloquear" })).toHaveCount(0);

    // --- La otra persona no recibe ningún aviso: solo ve la conversación cerrada.
    const host = await login(browser, "diego@convivo.test");
    await host.goto(conversationUrl);
    await expect(host.getByTestId("conversation-closed")).toBeVisible();
    await expect(host.getByLabel("Escribe un mensaje")).toHaveCount(0);
    await expect(host.getByTestId("blocked-by-me")).toHaveCount(0);
    await expect(host.getByText(/bloquead/i)).toHaveCount(0);
    const notified = await admin.from("notifications").select("id").eq("user_id", DIEGO).like("body", `%${tag}%`);
    expect(notified.data ?? []).toHaveLength(0);

    // --- Quien bloquea lo ve en su cuenta y lo deshace: la conversación vuelve a abrirse.
    await guest.getByTestId("blocked-by-me").getByRole("link", { name: "Mi cuenta" }).click();
    await expect(guest).toHaveURL(/\/cuenta#bloqueos$/);
    const blocked = guest.getByRole("region", { name: "Personas bloqueadas" });
    await expect(blocked.getByText("Diego Fernández")).toBeVisible();
    await blocked.getByRole("button", { name: "Desbloquear a Diego Fernández" }).click();
    await expect(blocked.getByText("No has bloqueado a nadie.")).toBeVisible();

    await guest.goto(conversationUrl);
    await guest.waitForLoadState("networkidle");
    const again = `Perdona, sigo interesada. (${tag})`;
    await guest.getByLabel("Escribe un mensaje").fill(again);
    await guest.getByRole("button", { name: "Enviar" }).click();
    await expect(guest.getByRole("region", { name: "Mensajes" }).getByText(again)).toBeVisible();
  });

  test("quien está bloqueado y tenía la conversación abierta, al escribir ve que está cerrada", async ({ browser }) => {
    test.setTimeout(90_000);
    const tag = Math.random().toString(36).slice(2, 8);
    const guest = await register(browser, `Uxía ${tag}`);
    const conversationUrl = await expressInterest(guest, tag);
    await guest.waitForLoadState("networkidle");

    // Diego bloquea a la interesada mientras ella tiene el chat abierto.
    const host = await login(browser, "diego@convivo.test");
    await host.goto(conversationUrl);
    await host.waitForLoadState("networkidle");
    const dialog = acceptNextDialog(host);
    await host.getByRole("region", { name: "Denunciar o bloquear" }).getByRole("button", { name: "Bloquear" }).click();
    await dialog;
    await expect(host.getByTestId("blocked-by-me")).toBeVisible();

    await guest.getByLabel("Escribe un mensaje").fill("¿Sigue libre la habitación?");
    await guest.getByRole("button", { name: "Enviar" }).click();
    await expect(guest.getByTestId("conversation-closed")).toBeVisible();
    await expect(guest.getByText(/bloquead/i)).toHaveCount(0);
    // Tampoco puede escribir sobre otro anuncio de Diego, y el motivo no menciona el bloqueo.
    await guest.goto("/anuncios/b0000000-0000-4000-8000-000000000004");
    await guest.getByLabel(/Escribe a Diego/).fill("Hola Diego, también me interesa este piso para el curso que viene.");
    await guest.getByRole("button", { name: "Me interesa" }).click();
    await expect(guest.getByRole("alert").filter({ hasText: "Ahora mismo no puedes escribir sobre este anuncio" })).toBeVisible();

    // Limpieza: Diego es una cuenta compartida del seed (solo este bloqueo: hay otras pruebas a la vez).
    const admin = adminClient();
    const interest = await admin.from("interests").select("from_user").eq("id", conversationUrl.split("/").pop()!).single();
    await admin.from("blocks").delete().eq("blocker_id", DIEGO).eq("blocked_id", interest.data!.from_user);
  });
});

test.describe("rechazo definitivo explicado (duda 1)", () => {
  requireSupabase();

  test("el casero ve «No podrás deshacerlo» antes de rechazar y el rechazado, que ya no puede escribir", async ({ browser }) => {
    test.setTimeout(90_000);
    const tag = Math.random().toString(36).slice(2, 8);
    const guest = await register(browser, `Icía ${tag}`);
    const conversationUrl = await expressInterest(guest, tag);

    const host = await login(browser, "diego@convivo.test");
    await host.goto(conversationUrl);
    await host.waitForLoadState("networkidle");
    await expect(host.getByText("Rechazar es definitivo: no podrás deshacerlo.")).toBeVisible();
    const dialog = acceptNextDialog(host);
    await host.getByRole("button", { name: "Rechazar" }).click();
    expect(await dialog).toContain("No podrás deshacerlo");
    await expect(host.getByText(/Interés\s+rechazado/)).toBeVisible();
    await expect(host.getByRole("button", { name: "Aceptar interés" })).toHaveCount(0);

    await guest.goto(conversationUrl);
    await expect(guest.getByTestId("declined-notice")).toContainText("Diego Fernández ha rechazado tu interés.");
    await expect(guest.getByTestId("declined-notice")).toContainText("Ya no puedes escribir sobre este anuncio");
    await expect(guest.getByLabel("Escribe un mensaje")).toHaveCount(0);
    await guest.goto(LISTING);
    await expect(guest.getByText(/Ya no puedes escribir sobre este anuncio/)).toBeVisible();
    await expect(guest.getByRole("button", { name: "Me interesa" })).toHaveCount(0);
  });
});

test.describe("estancia registrada con fechas pasadas (dudas 2 y 3, menor 18)", () => {
  requireSupabase();
  test.skip(({ browserName }) => !process.env.SUPABASE_SERVICE_ROLE_KEY || browserName !== "chromium");

  test("aviso fuerte al registrarla, reseñas a los 7 días con la etiqueta, y aviso «Te toca» para cerrarla", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name !== "escritorio", "Basta con un navegador para el circuito completo.");
    test.setTimeout(150_000);
    const admin = adminClient();
    const tag = Math.random().toString(36).slice(2, 8);
    const guest = await register(browser, `Antía ${tag}`);
    const guestId = (await guest.getByRole("link", { name: "Mi perfil", exact: true }).getAttribute("href"))!.split("/").pop()!;
    const conversationUrl = await expressInterest(guest, tag);

    const host = await login(browser, "diego@convivo.test");
    await host.goto(conversationUrl);
    await host.waitForLoadState("networkidle");
    await host.getByRole("button", { name: "Aceptar interés" }).click();
    await expect(host.getByText(/Interés\s+aceptado/)).toBeVisible();

    // --- Al proponerla: aviso normal si ya empezó, y fuerte si todo el periodo ya pasó.
    await guest.goto(conversationUrl);
    await guest.waitForLoadState("networkidle");
    await expect(guest.getByTestId("past-dates-notice")).toHaveCount(0);
    await guest.getByLabel("Fecha de entrada").fill(day(-120));
    await expect(guest.getByTestId("past-dates-notice")).toHaveAttribute("data-strong", "false");
    await expect(guest.getByTestId("past-dates-notice")).toContainText("«Registrada a posteriori»");
    await guest.getByLabel(/Fecha de salida/).fill(day(-20));
    await expect(guest.getByTestId("past-dates-notice")).toHaveAttribute("data-strong", "true");
    await expect(guest.getByTestId("past-dates-notice")).toContainText("todas las fechas en el pasado");
    await expect(guest.getByTestId("past-dates-notice")).toContainText("7 días");
    await guest.getByRole("button", { name: "Proponer estancia" }).click();
    await expect(guest.getByText("Pendiente de confirmar")).toBeVisible();

    // --- Quien la confirma también ve el aviso antes del botón.
    await host.goto(conversationUrl);
    await expect(host.getByTestId("past-dates-notice")).toHaveAttribute("data-strong", "true");
    await host.getByRole("button", { name: "Confirmar estancia" }).click();
    // Confirmada con la fecha de fin ya pasada: no figura como «Activa» sin más.
    await expect(host.getByText("Terminó · sin cerrar")).toBeVisible();
    await expect(host.getByText("Registrada a posteriori", { exact: true })).toBeVisible();

    // --- Las reseñas NO se abren el mismo día: a los 7 días del registro.
    await guest.goto("/mis-resenas");
    await expect(guest.getByText(/podrás reseñar a partir del/)).toBeVisible();
    await expect(guest.getByText(/sus reseñas se abren 7 días después del registro/)).toBeVisible();
    await expect(guest.getByRole("link", { name: /Escribir reseña/ })).toHaveCount(0);
    const stay = (await admin.from("stays").select("id, registered_late, activated_at").eq("guest_id", guestId).single()).data!;
    expect(stay.registered_late).toBe(true);

    // --- «Te toca»: cerrar la estancia. No se cierra sola.
    await guest.goto("/avisos");
    const todo = guest.getByTestId("avisos-pendientes");
    await expect(todo.getByText("Una estancia ha llegado a su fecha de fin")).toBeVisible();
    await todo.getByRole("link", { name: /Una estancia ha llegado a su fecha de fin/ }).click();
    await expect(guest).toHaveURL(new RegExp(`/mis-estancias\\?cerrar=${stay.id}`));
    await guest.waitForLoadState("networkidle");
    await expect(guest.getByTestId("stay-overdue")).toBeVisible();
    const dialog = acceptNextDialog(guest);
    await guest.getByRole("button", { name: "Cerrar estancia" }).click();
    expect(await dialog).toMatch(/Quedará como terminada el/);
    await expect(guest.getByText("Terminada", { exact: true })).toBeVisible();
    await expect(guest.getByTestId("stay-overdue")).toHaveCount(0);
    // El aviso queda atendido, también para Diego.
    await guest.goto("/avisos");
    await expect(guest.getByTestId("avisos-pendientes")).toHaveCount(0);
    const pending = await admin.from("notifications").select("resolved_at").eq("kind", "stay_to_close").eq("url", `/mis-estancias?cerrar=${stay.id}`);
    expect((pending.data ?? []).every((n) => n.resolved_at !== null)).toBe(true);
    // Se cerró con su fecha de fin, no con la de hoy.
    expect((await admin.from("stays").select("status, end_date").eq("id", stay.id).single()).data).toEqual({ status: "ended", end_date: day(-20) });

    // --- Pasan los 7 días (se simula moviendo la fecha del registro): ya se puede reseñar.
    const moved = await admin.from("stays").update({ activated_at: iso(-8) }).eq("id", stay.id);
    expect(moved.error).toBeNull();
    await guest.goto("/mis-resenas");
    await guest.getByRole("link", { name: "Escribir reseña del propietario/a: Diego Fernández" }).click();
    for (const c of ["Comunicación", "Trato", "Cumplimiento", "Fianza"]) {
      await guest.getByRole("group", { name: c }).getByLabel("5 de 5").check({ force: true });
    }
    await guest.getByRole("group", { name: "Valoración general" }).getByLabel("4 de 5").check({ force: true });
    const text = `Todo correcto durante la estancia y buena comunicación con el propietario. (${tag})`;
    await guest.getByLabel("Tu experiencia").fill(text);
    await guest.getByRole("button", { name: "Enviar reseña" }).click();
    await expect(guest).toHaveURL(/\/mis-resenas\?enviada=/);
    const mine = guest.getByRole("listitem").filter({ hasText: text });
    await expect(mine.getByText("Registrada a posteriori", { exact: true })).toBeVisible();

    // --- Publicada, cualquiera la ve con la etiqueta en el perfil de Diego.
    const review = (await admin.from("reviews").select("id, registered_late").eq("author_id", guestId).single()).data!;
    expect(review.registered_late).toBe(true);
    expect((await admin.from("reviews").update({ published_at: iso(-1) }).eq("id", review.id)).error).toBeNull();
    const visitor = await (await browser.newContext()).newPage();
    await visitor.goto(`/perfil/${DIEGO}`);
    const card = visitor.getByRole("listitem").filter({ hasText: text });
    await expect(card.getByTestId("registered-late")).toHaveText("Registrada a posteriori");
  });
});

test.describe("ocultación cautelar: el autor se entera (duda 5)", () => {
  requireSupabase();
  test.skip(({ browserName }) => !process.env.SUPABASE_SERVICE_ROLE_KEY || browserName !== "chromium");

  test("al ocultar una reseña recibida, su autora recibe aviso y email, y ve el estado real", async ({ browser }, testInfo) => {
    test.skip(testInfo.project.name !== "escritorio", "Basta con un navegador para el circuito de moderación.");
    test.setTimeout(120_000);
    const admin = adminClient();
    const tag = Math.random().toString(36).slice(2, 8);
    const guest = await register(browser, `Sabela ${tag}`);
    const guestId = (await guest.getByRole("link", { name: "Mi perfil", exact: true }).getAttribute("href"))!.split("/").pop()!;

    // Estancia terminada hace 2 días y reseña ya publicada sobre Diego.
    const { error } = await admin.from("stays").insert({
      listing_id: ELVINA_ROOM, host_id: DIEGO, guest_id: guestId,
      start_date: day(-200), end_date: day(-2), status: "ended",
      host_confirmed_at: iso(-200), guest_confirmed_at: iso(-200), activated_at: iso(-200), ended_at: iso(-2),
    });
    expect(error).toBeNull();
    const text = `La habitación estaba bien, pero la comunicación fue regular casi siempre. (${tag})`;
    await guest.goto("/mis-resenas");
    await guest.getByRole("link", { name: "Escribir reseña del propietario/a: Diego Fernández" }).click();
    for (const c of ["Comunicación", "Trato", "Cumplimiento", "Fianza"]) {
      await guest.getByRole("group", { name: c }).getByLabel("5 de 5").check({ force: true });
    }
    await guest.getByRole("group", { name: "Valoración general" }).getByLabel("4 de 5").check({ force: true });
    await guest.getByLabel("Tu experiencia").fill(text);
    await guest.getByRole("button", { name: "Enviar reseña" }).click();
    await expect(guest).toHaveURL(/\/mis-resenas\?enviada=/);
    const review = (await admin.from("reviews").select("id").eq("author_id", guestId).single()).data!;
    expect((await admin.from("reviews").update({ published_at: iso(-1) }).eq("id", review.id)).error).toBeNull();
    await guest.goto("/mis-resenas");
    const mine = guest.getByRole("listitem").filter({ hasText: text });
    await expect(mine.getByText("Publicada", { exact: true })).toBeVisible();

    // --- Diego, que la ha recibido, la oculta cautelarmente desde su perfil.
    const host = await login(browser, "diego@convivo.test");
    await host.goto(`/perfil/${DIEGO}`);
    await host.waitForLoadState("networkidle");
    const card = host.getByRole("listitem").filter({ hasText: text });
    await card.getByText("Denunciar reseña").click();
    await card.getByLabel("Motivo").selectOption("personal_data");
    await card.getByRole("button", { name: "Enviar denuncia" }).click();
    await expect(card.getByText("Gracias. La reseña queda oculta hasta que la revisemos.")).toBeVisible();

    // Los demás ya no la ven.
    const visitor = await (await browser.newContext()).newPage();
    await visitor.goto(`/perfil/${DIEGO}`);
    await expect(visitor.getByText(text)).toHaveCount(0);

    // --- La autora: aviso en la app con el motivo y la vía para responder, y email.
    await guest.goto("/avisos");
    const notice = guest.getByRole("listitem").filter({ hasText: "Una reseña tuya está oculta mientras la revisamos" });
    await expect(notice).toBeVisible();
    await expect(notice).toContainText("datos personales");
    await expect(notice).toContainText("canal de reclamaciones");
    await expect(notice).not.toContainText("Diego");
    if (process.env.MAILPIT_URL) {
      await expect.poll(mailpitSubjects).toContainEqual("Una reseña tuya está oculta mientras la revisamos");
    }

    // --- Y su estado real: ya no figura como «Publicada».
    await notice.getByRole("link").click();
    await expect(guest).toHaveURL(new RegExp(`/mis-resenas\\?oculta=${review.id}`));
    await expect(mine.getByText("Oculta mientras la revisamos", { exact: true })).toBeVisible();
    await expect(mine.getByText("Publicada", { exact: true })).toHaveCount(0);
    await expect(mine.getByTestId("review-hidden")).toContainText("solo la ves tú");
    // También en la tarjeta pública, donde ella sí sigue viéndola.
    await guest.goto(`/perfil/${DIEGO}`);
    await expect(guest.getByRole("listitem").filter({ hasText: text }).getByTestId("review-hidden")).toBeVisible();
  });
});
