import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Borrar tu cuenta de Hommie", description: "Cómo borrar tu cuenta y tus datos en Hommie." };

const linkClass = "font-semibold text-brand underline";

/** Enlace público que pide Google Play: borrar la cuenta sin abrir la app. */
export default function DeleteAccountInfoPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-8 px-4 py-8 leading-relaxed sm:py-12">
      <h1 className="text-2xl font-extrabold tracking-tight">Borrar tu cuenta de Hommie</h1>
      <ol className="list-decimal space-y-2 pl-5">
        <li>
          <Link href="/entrar?next=/cuenta" className={linkClass}>
            Entra en tu cuenta
          </Link>{" "}
          (en la app o en la web).
        </li>
        <li>Abre «Perfil» y después «Mi cuenta».</li>
        <li>En «Borrar mi cuenta», escribe BORRAR y confirma. El borrado es inmediato.</li>
      </ol>
      <p>
        Si no puedes entrar, escribe desde el email de tu cuenta a{" "}
        <a href="mailto:info@hommie.es" className={linkClass}>
          info@hommie.es
        </a>{" "}
        y la borramos.
      </p>
      <section className="space-y-2">
        <h2 className="text-lg font-bold">Qué se borra y qué se conserva</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Se borran tu perfil, tu foto, tus anuncios, tus conversaciones, tus avisos y los datos de tu móvil.</li>
          <li>Las reseñas se conservan sin tu nombre.</li>
          <li>Los contratos firmados, con sus inventarios y la fianza, se conservan porque son también de la otra parte.</li>
          <li>Una huella cifrada de tu email y de tu conexión se guarda 2 años para evitar fraudes.</li>
        </ul>
        <p>
          Más detalle en la{" "}
          <Link href="/privacidad" className={linkClass}>
            política de privacidad
          </Link>
          .
        </p>
      </section>
    </div>
  );
}
