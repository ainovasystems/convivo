/**
 * Scripts que la app inyecta en la web para lo que un WebView no hace solo:
 * imprimir a PDF, descargar ficheros y registrar el móvil para los avisos.
 */

export type BridgeMessage =
  | { type: "print"; html: string }
  | { type: "download"; name: string; content: string }
  | { type: "download-failed" }
  | { type: "session"; loggedIn: boolean };

export function parseBridgeMessage(raw: string): BridgeMessage | null {
  try {
    const data = JSON.parse(raw) as Partial<Record<string, unknown>>;
    if (data.type === "print" && typeof data.html === "string") return { type: "print", html: data.html };
    if (data.type === "download" && typeof data.name === "string" && typeof data.content === "string") {
      // Solo el nombre del fichero: nada de rutas.
      return { type: "download", name: data.name.replace(/[^\w.-]+/g, "-").replace(/^\.+/, "") || "hommie.json", content: data.content };
    }
    if (data.type === "download-failed") return { type: "download-failed" };
    if (data.type === "session" && typeof data.loggedIn === "boolean") return { type: "session", loggedIn: data.loggedIn };
    return null;
  } catch {
    return null;
  }
}

/** Se ejecuta antes de que cargue cada página. */
export const BEFORE_LOAD_SCRIPT = `
(function () {
  if (window.__hommie) return;
  window.__hommie = true;
  var send = function (message) { window.ReactNativeWebView.postMessage(JSON.stringify(message)); };

  // «Descargar o imprimir (PDF)»: la app genera el PDF con la página tal como está.
  window.print = function () {
    var page = document.documentElement.cloneNode(true);
    Array.prototype.forEach.call(page.querySelectorAll("script, noscript"), function (el) { el.remove(); });
    var base = document.createElement("base");
    base.href = location.origin + "/";
    page.querySelector("head").prepend(base);
    send({ type: "print", html: "<!DOCTYPE html>" + page.outerHTML });
  };

  // Enlaces de descarga («Descargar mis datos»).
  document.addEventListener("click", function (event) {
    var link = event.target && event.target.closest ? event.target.closest("a[download]") : null;
    if (!link || link.origin !== location.origin) return;
    event.preventDefault();
    fetch(link.href, { credentials: "same-origin" })
      .then(function (response) {
        if (!response.ok) throw new Error(String(response.status));
        var header = response.headers.get("content-disposition") || "";
        var match = /filename="([^"]+)"/.exec(header);
        return response.text().then(function (content) {
          send({ type: "download", name: match ? match[1] : "hommie.json", content: content });
        });
      })
      .catch(function () { send({ type: "download-failed" }); });
  }, true);

  // Saber si hay sesión, al entrar y cada vez que cambia la pantalla.
  var last = null;
  var check = function () {
    if (location.pathname === last) return;
    last = location.pathname;
    fetch("/api/push/device", { credentials: "same-origin", cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) { if (data) send({ type: "session", loggedIn: data.loggedIn === true }); })
      .catch(function () {});
  };
  window.addEventListener("load", check);
  setInterval(check, 1500);
})();
true;
`;

/** Alta (con sesión) o baja (sin ella) de este móvil para los avisos. */
export function deviceScript(method: "POST" | "DELETE", token: string, platform: "ios" | "android"): string {
  const body = JSON.stringify(JSON.stringify({ token, platform }));
  return `fetch("/api/push/device", { method: "${method}", credentials: "same-origin", headers: { "content-type": "application/json" }, body: ${body} }).catch(function () {}); true;`;
}
