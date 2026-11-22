import Image from "next/image";

import { publicStorageUrl } from "@/lib/storage";

const SIZES = { sm: 40, md: 64, lg: 112 } as const;

/**
 * Iniciales del nombre, solo con letras (de cualquier alfabeto): «[Cuenta] de
 * prueba» da «CD», no «[D». Si no hay ninguna letra, «?».
 */
export function initialsOf(name: string): string {
  return (
    name
      .split(/\s+/)
      .map((w) => w.match(/\p{L}/u)?.[0])
      .filter((c): c is string => Boolean(c))
      .slice(0, 2)
      .map((c) => c.toLocaleUpperCase("es"))
      .join("") || "?"
  );
}

export function Avatar({
  name,
  path,
  size = "md",
}: {
  name: string;
  path: string | null;
  size?: keyof typeof SIZES;
}) {
  const px = SIZES[size];
  const initials = initialsOf(name);

  if (path) {
    return (
      <Image
        src={publicStorageUrl("avatars", path)}
        alt={`Foto de ${name}`}
        width={px}
        height={px}
        className="shrink-0 rounded-full border border-border object-cover"
        style={{ width: px, height: px }}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-brand/15 font-semibold text-brand"
      style={{ width: px, height: px, fontSize: px / 2.6 }}
    >
      {initials}
    </span>
  );
}
