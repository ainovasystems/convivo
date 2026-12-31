import Link from "next/link";

import { signOut } from "@/app/(auth)/actions";

/**
 * Opciones del propio perfil, como en cualquier app: una fila para cada cosa.
 * Es el ÚNICO sitio de lo que cuelga de la persona (decisión 100): no se repite en
 * la barra de arriba ni en «Avisos», y no incluye lo que ya está en las pestañas
 * (Buscar, Mensajes, Publicar y Avisos).
 */
const OPTIONS = [
  { href: "/perfil/editar", label: "Editar perfil", hint: "Foto, presentación y hábitos" },
  { href: "/cuenta", label: "Mi cuenta", hint: "Tus datos, personas bloqueadas y borrar la cuenta" },
  { href: "/mis-anuncios", label: "Mis anuncios", hint: "Editar, pausar o cerrar" },
  { href: "/mis-alertas", label: "Mis alertas", hint: "Avisos de anuncios que encajen" },
  { href: "/mis-estancias", label: "Estancias", hint: "Confirmadas y propuestas" },
  { href: "/contratos", label: "Contratos", hint: "Firmar, inventario y fianza" },
  { href: "/mis-resenas", label: "Reseñas", hint: "Pendientes y escritas" },
  { href: "/invita-casero", label: "Invita a tu casero", hint: "Para firmar y guardar todo en Hommie" },
];
const ADMIN_OPTION = { href: "/admin", label: "Moderación", hint: "Denuncias y anuncios marcados" };

const rowClass =
  "flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-surface focus-visible:outline-2 focus-visible:-outline-offset-2";

export function ProfileMenu({ isAdmin }: { isAdmin: boolean }) {
  const options = isAdmin ? [...OPTIONS, ADMIN_OPTION] : OPTIONS;
  return (
    <nav aria-label="Tus opciones">
      <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border">
        {options.map((option) => (
          <li key={option.href}>
            <Link href={option.href} className={rowClass}>
              <span>
                <span className="block font-medium">{option.label}</span>
                <span className="block text-sm text-muted">{option.hint}</span>
              </span>
              <span aria-hidden="true" className="text-muted">
                ›
              </span>
            </Link>
          </li>
        ))}
        <li>
          <form action={signOut}>
            <button type="submit" className={rowClass + " font-medium"}>
              Salir
            </button>
          </form>
        </li>
      </ul>
    </nav>
  );
}
