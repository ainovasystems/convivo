import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Ayuda y contacto", description: "Cómo contactar con Hommie y resolver las dudas más habituales." };

const linkClass = "font-semibold text-brand underline";

/** Página de soporte: la piden las tiendas de apps (contacto publicado y accesible). */
export default function SupportPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-8 px-4 py-8 leading-relaxed sm:py-12">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Ayuda y contacto</h1>
        <p className="mt-2 text-muted">
          Escríbenos a{" "}
          <a href="mailto:info@hommie.es" className={linkClass}>
            info@hommie.es
          </a>
          .
        </p>
      </div>

      <section className="space-y-2">
        <h2 className="text-lg font-bold">Alguien me molesta o hay un contenido que no debería estar</h2>
        <p>
          En la conversación tienes «Denunciar» y «Bloquear». Para un anuncio, un perfil o una reseña, usa{" "}
          <Link href="/denunciar" className={linkClass}>
            Denunciar contenido
          </Link>
          , tengas cuenta o no.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold">He olvidado mi contraseña</h2>
        <p>
          <Link href="/recuperar" className={linkClass}>
            Pide un enlace para cambiarla
          </Link>
          .
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-bold">Quiero borrar mi cuenta</h2>
        <p>
          <Link href="/eliminar-cuenta" className={linkClass}>
            Cómo borrar tu cuenta y tus datos
          </Link>
          .
        </p>
      </section>

      <p className="rounded-2xl bg-brand-soft px-4 py-3 font-semibold">Nunca pagues nada antes de ver el piso.</p>
    </div>
  );
}
