import type { NextConfig } from "next";

import { STATIC_SECURITY_HEADERS } from "./src/lib/security/headers";

/**
 * Nombres alternativos de las variables (algunos paneles no dejan usar
 * mayúsculas ni guiones bajos): projecturl, publickey, secretkey, siteurl y sentrydsn.
 * Las públicas se copian a NEXT_PUBLIC_* en el build para que lleguen al
 * navegador; secretkey solo se lee en el servidor (src/lib/supabase/admin.ts).
 * Si existen, los nombres en minúscula MANDAN sobre los estándar: así una
 * integración que cree NEXT_PUBLIC_SUPABASE_URL hacia otro proyecto no pisa
 * la configuración puesta a mano.
 */
const supabaseUrl = process.env.projecturl ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.publickey ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const siteUrl = process.env.siteurl ?? process.env.NEXT_PUBLIC_SITE_URL;
// Sentry (opcional): sin DSN está apagado. Ver src/lib/monitoring/sentry-options.ts.
const sentryDsn = process.env.sentrydsn || process.env.NEXT_PUBLIC_SENTRY_DSN;
const publicEnv: Record<string, string> = {};
if (siteUrl) publicEnv.NEXT_PUBLIC_SITE_URL = siteUrl;
if (supabaseUrl) publicEnv.NEXT_PUBLIC_SUPABASE_URL = supabaseUrl;
if (supabaseAnonKey) publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY = supabaseAnonKey;
if (sentryDsn) publicEnv.NEXT_PUBLIC_SENTRY_DSN = sentryDsn;
// Entorno y versión para agrupar los errores en Sentry (los pone Vercel en el build).
if (process.env.VERCEL_ENV) publicEnv.NEXT_PUBLIC_VERCEL_ENV = process.env.VERCEL_ENV;
if (process.env.VERCEL_GIT_COMMIT_SHA) publicEnv.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA = process.env.VERCEL_GIT_COMMIT_SHA;

function supabaseImagePattern() {
  const raw = supabaseUrl;
  if (!raw) return { protocol: "https" as const, hostname: "*.supabase.co", pathname: "/storage/v1/object/public/**" };
  const url = new URL(raw);
  return {
    protocol: url.protocol.replace(":", "") as "http" | "https",
    hostname: url.hostname,
    port: url.port,
    pathname: "/storage/v1/object/public/**",
  };
}

const nextConfig: NextConfig = {
  env: publicEnv,
  poweredByHeader: false,
  // Metadatos (título, descripción, canonical, Open Graph) SIEMPRE en el <head>.
  // Por defecto Next los envía después, dentro del <body>, a los visitantes que
  // no son buscadores conocidos; WhatsApp, Lighthouse o un rastreador nuevo
  // podrían no leerlos. Cuesta una fracción de TTFB y asegura el SEO técnico.
  htmlLimitedBots: /.*/,
  async headers() {
    // La CSP no va aquí: lleva un nonce por petición y la pone src/middleware.ts.
    return [{ source: "/:path*", headers: [...STATIC_SECURITY_HEADERS] }];
  },
  images: { remotePatterns: [supabaseImagePattern()] },
  webpack(config, { isServer }) {
    // libheif-js (fotos HEIC del iPhone, src/lib/images/compress.ts) nombra módulos de
    // Node que en el navegador no usa: se le dice a webpack que no los busque.
    if (!isServer) config.resolve.fallback = { ...config.resolve.fallback, fs: false, path: false, crypto: false };
    return config;
  },
  experimental: {
    // Subida de avatar (2 MB) por Server Action: el límite por defecto es 1 MB.
    serverActions: { bodySizeLimit: "3mb" },
  },
};

export default nextConfig;
