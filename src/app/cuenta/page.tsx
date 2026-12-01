import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { BlockedList } from "@/components/account/blocked-list";
import { DeleteAccountForm } from "@/components/account/delete-account-form";
import { getCurrentUser } from "@/lib/auth";
import { getMyBlocks } from "@/lib/conversations/queries";
import { formatDate } from "@/lib/reviews/labels";

export const metadata: Metadata = { title: "Mi cuenta", robots: { index: false } };

export default async function AccountPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/entrar?next=/cuenta");
  const blocks = await getMyBlocks();

  return (
    <div className="mx-auto max-w-2xl space-y-10 px-4 py-8 sm:py-12">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Mi cuenta</h1>
        <p className="mt-2 text-muted">
          Cuenta: <span className="font-semibold text-foreground">{user.email}</span>
        </p>
      </div>

      <section aria-labelledby="exportar" className="space-y-3 rounded-3xl border border-border bg-background p-5 shadow-[var(--shadow-card)]">
        <h2 id="exportar" className="text-lg font-bold">
          Descargar mis datos
        </h2>
        <p className="text-sm text-muted">
          Un archivo JSON con tu perfil, tus anuncios (con su dirección), tus conversaciones, tus estancias, tus contratos
          (con los datos que escribiste en ellos: DNI/NIE, domicilio y email), sus inventarios, el seguimiento y la liquidación de
          la fianza, las reseñas que has escrito y las ya publicadas sobre ti.
        </p>
        {/* Enlace normal (no next/link): es una descarga, no una página. */}
        <a
          href="/api/mis-datos"
          download
          className="inline-flex rounded-full border border-brand px-5 py-2.5 font-bold text-brand hover:bg-brand-soft"
        >
          Descargar mis datos
        </a>
      </section>

      <section id="bloqueos" aria-labelledby="bloqueos-titulo" className="scroll-mt-20 space-y-3 rounded-3xl border border-border bg-background p-5 shadow-[var(--shadow-card)]">
        <h2 id="bloqueos-titulo" className="text-lg font-bold">
          Personas bloqueadas
        </h2>
        <p className="text-sm text-muted">
          Quien está bloqueado no puede escribirte ni mostrar interés en tus anuncios, y tú tampoco a esa persona. No se le
          avisa. Los contratos, las estancias y las reseñas que ya tengáis no cambian. Se bloquea desde la conversación.
        </p>
        <BlockedList
          blocked={blocks.map((b) => ({
            id: b.blocked_id,
            name: b.blocked?.display_name ?? "Usuario eliminado",
            since: formatDate(b.created_at),
          }))}
        />
      </section>

      <section aria-labelledby="borrar" className="space-y-4 rounded-3xl border border-red-200 bg-red-50/60 p-5">
        <h2 id="borrar" className="text-lg font-bold text-red-900">
          Borrar mi cuenta
        </h2>
        <div className="space-y-2 text-sm text-red-950">
          <p>Es definitivo y no se puede deshacer. Al borrarla:</p>
          <ul className="list-disc space-y-1 pl-5">
            <li>Se borran tu perfil, tu foto, tus conversaciones, tus avisos y las fotos de tus anuncios.</li>
            <li>Tus anuncios se borran. Si alguno tiene estancias registradas, se cierra y se quita su dirección.</li>
            <li>
              <strong>Las reseñas no se borran: se desvinculan de tu cuenta.</strong> Las que escribiste y las que
              recibiste se quedan, pero en lugar de tu nombre aparece «Usuario eliminado». Así no desaparece la
              reputación que otras personas ganaron contigo y las valoraciones siguen siendo fiables.
            </li>
            <li>
              <strong>Los contratos firmados se conservan, bloqueados:</strong> son documentos compartidos con la otra parte. Se
              quedan con lo que consta en ellos (nombre, DNI/NIE, domicilio, email y firma), sus inventarios con fotos, el resguardo
              y el seguimiento y la liquidación de la fianza. Los borradores se borran y los pendientes de firma se cancelan.
            </li>
            <li>
              Ten en cuenta que quien convivió contigo puede deducir que una reseña era tuya por la estancia a la que
              corresponde.
            </li>
          </ul>
          <p>
            Para que nadie pueda borrar su cuenta y empezar de cero escapando de sus reseñas, guardamos durante 2 años una huella
            cifrada de tu email (no el email) y de tu conexión. Si vuelves a registrarte con el mismo email, recuperarás tu
            historial de reseñas.
          </p>
          <p>Si quieres guardar una copia, descarga antes tus datos.</p>
        </div>
        <DeleteAccountForm />
      </section>
    </div>
  );
}
