import { describe, expect, it } from "vitest";

import { deviceScript, parseBridgeMessage } from "../../mobile/src/bridge";
import { linkTarget, urlFromDeepLink, urlFromPath } from "../../mobile/src/links";
import { sendExpoPush } from "@/lib/push/expo";
import { pushWebhookSchema } from "@/lib/push/schema";

const WEB = "https://hommie.es";

describe("qué se abre dentro de la app", () => {
  it("la web propia y el cobro, dentro; el resto, fuera", () => {
    expect(linkTarget("https://hommie.es/anuncios", WEB)).toBe("app");
    expect(linkTarget("https://www.hommie.es/anuncios", WEB)).toBe("app");
    expect(linkTarget("https://checkout.stripe.com/c/pay/x", WEB)).toBe("app");
    expect(linkTarget("https://sede.xunta.gal/", WEB)).toBe("browser");
    expect(linkTarget("https://hommie.es.estafa.example/", WEB)).toBe("browser");
    expect(linkTarget("http://hommie.es/", WEB)).toBe("browser");
    expect(linkTarget("mailto:info@hommie.es", WEB)).toBe("system");
  });

  it("un enlace o un aviso nunca sacan la app de Hommie", () => {
    expect(urlFromDeepLink("hommie://mensajes/1", WEB)).toBe("https://hommie.es/mensajes/1");
    expect(urlFromDeepLink("https://hommie.es/auth/callback?code=1", WEB)).toBe("https://hommie.es/auth/callback?code=1");
    expect(urlFromDeepLink("https://otra.example/avisos", WEB)).toBeNull();
    expect(urlFromPath("/avisos/abc", WEB)).toBe("https://hommie.es/avisos/abc");
    expect(urlFromPath("//otra.example", WEB)).toBeNull();
    expect(urlFromPath("https://otra.example", WEB)).toBeNull();
  });
});

describe("puente entre la web y la app", () => {
  it("solo admite mensajes conocidos y limpia el nombre del fichero", () => {
    expect(parseBridgeMessage('{"type":"session","loggedIn":true}')).toEqual({ type: "session", loggedIn: true });
    expect(parseBridgeMessage('{"type":"download","name":"../../x y.json","content":"{}"}')).toEqual({ type: "download", name: "-..-x-y.json", content: "{}" });
    expect(parseBridgeMessage('{"type":"otra"}')).toBeNull();
    expect(parseBridgeMessage("no es json")).toBeNull();
  });

  it("el script de alta no deja colar código en el identificador", () => {
    const script = deviceScript("POST", 'x"}); alert(1); ({"', "ios");
    expect(() => new Function(script)).not.toThrow();
    expect(script).not.toContain('x"}); alert');
  });
});

describe("envío de avisos", () => {
  it("devuelve los móviles que ya no existen", async () => {
    const fetcher = (async () =>
      new Response(JSON.stringify({ data: [{ status: "ok" }, { status: "error", details: { error: "DeviceNotRegistered" } }] }))) as typeof fetch;
    const message = { title: "t", data: { url: "/avisos" } };
    expect(await sendExpoPush([{ to: "a", ...message }, { to: "b", ...message }], fetcher)).toEqual(["b"]);
  });

  it("el webhook solo admite altas de avisos y mensajes, sin guardar el texto del mensaje", () => {
    const parsed = pushWebhookSchema.parse({
      type: "INSERT",
      table: "messages",
      record: { interest_id: "0b0c3a52-8a9c-4f3e-9a57-2a2b7a3f1a11", sender_id: "0b0c3a52-8a9c-4f3e-9a57-2a2b7a3f1a12", body: "secreto" },
    });
    expect(JSON.stringify(parsed)).not.toContain("secreto");
    expect(pushWebhookSchema.safeParse({ type: "DELETE", table: "messages", record: {} }).success).toBe(false);
  });
});
