import type { Metadata } from "next";

import { ShareInvite } from "@/components/invite/share-invite";
import { getSiteUrl } from "@/lib/site-url";

export const metadata: Metadata = { title: "Invita a tu casero", robots: { index: false } };

export default async function InvitePage() {
  const text =
    "Hola. ¿Hacemos el alquiler por Hommie? Deja el contrato firmado, el inventario con fotos y el seguimiento de la fianza en un mismo sitio. " +
    `Puedes crear tu cuenta aquí: ${await getSiteUrl()}/registro?canal=inquilino`;
  return (
    <div className="mx-auto max-w-xl space-y-4 px-4 py-8">
      <h1 className="text-2xl font-extrabold tracking-tight">Invita a tu casero</h1>
      <p className="text-muted">Si tu casero no está en Hommie, mándale este mensaje. Lo envías tú: no guardamos sus datos.</p>
      <blockquote className="rounded-2xl bg-surface p-4 text-sm">{text}</blockquote>
      <ShareInvite text={text} />
    </div>
  );
}
