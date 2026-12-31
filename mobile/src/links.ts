/**
 * Qué se abre dentro de la app y qué fuera. Funciones puras, probadas desde la
 * web en tests/unit/mobile-links.test.ts.
 */

/** Dominios de pago que deben abrirse dentro de la app (cobro por redirección). */
const PAYMENT_HOSTS = ["checkout.stripe.com", "connect.stripe.com", "billing.stripe.com", "hooks.stripe.com"];

/** Esquema propio de la app: hommie://perfil/editar */
export const APP_SCHEME = "hommie";

export type LinkTarget = "app" | "browser" | "system";

function parse(url: string): URL | null {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

/** El mismo sitio, con o sin «www». */
function isOwnSite(url: URL, webUrl: string): boolean {
  const web = new URL(webUrl);
  const bare = (host: string) => host.replace(/^www\./, "");
  return url.protocol === web.protocol && bare(url.host) === bare(web.host);
}

export function linkTarget(url: string, webUrl: string): LinkTarget {
  if (url === "about:blank" || url === "about:srcdoc") return "app";
  const parsed = parse(url);
  if (!parsed) return "system";
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return "system"; // mailto:, tel:…
  if (isOwnSite(parsed, webUrl)) return "app";
  if (parsed.protocol === "https:" && PAYMENT_HOSTS.includes(parsed.hostname)) return "app";
  return "browser";
}

/**
 * Dirección que debe cargar la app al abrirla desde un enlace (email, aviso).
 * Solo devuelve direcciones de la propia web: un enlace ajeno se ignora.
 */
export function urlFromDeepLink(link: string | null | undefined, webUrl: string): string | null {
  if (!link) return null;
  const base = webUrl.replace(/\/$/, "");
  if (link.startsWith(`${APP_SCHEME}://`)) return `${base}/${link.slice(APP_SCHEME.length + 3).replace(/^\/+/, "")}`;
  const parsed = parse(link);
  if (!parsed || !isOwnSite(parsed, webUrl)) return null;
  return `${base}${parsed.pathname}${parsed.search}${parsed.hash}`;
}

/** Ruta interna de un aviso («/avisos/…») convertida en dirección completa. */
export function urlFromPath(path: unknown, webUrl: string): string | null {
  if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//") || path.includes("\\")) return null;
  return `${webUrl.replace(/\/$/, "")}${path}`;
}
