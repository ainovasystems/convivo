"use client";

import { useEffect, useRef, useState } from "react";

import { Avatar } from "@/components/profile/avatar";
import { compressImage, isHeicFile, PHOTO_ACCEPT, PHOTO_UNREADABLE } from "@/lib/images/compress";
import { avatarFileSchema } from "@/lib/validation/profile";

/** Mientras se convierte una foto del iPhone, el formulario espera (no es un error de la foto). */
export const AVATAR_PREPARING = "Espera un momento: estamos preparando la foto.";
/** Una foto del iPhone se convierte antes de mirar su peso; este es el tope de lo que se intenta abrir. */
const HEIC_MAX_INPUT_BYTES = 15 * 1024 * 1024;

/**
 * Foto de perfil DENTRO del formulario del perfil: se elige aquí y se guarda con
 * «Guardar perfil», como el resto (auditoría I7; antes tenía su propio botón y
 * «Guardar perfil» decía «Perfil guardado» sin guardar la foto).
 *
 * - `serverError`: lo que respondió el servidor sobre la foto.
 * - `onValidity`: avisa al formulario de si la foto elegida vale, para no enviarlo si no.
 * - `savedKey`: cambia cuando el servidor confirma el guardado; entonces se quita la vista previa.
 * - `removeFormId`: formulario aparte (no se pueden anidar) que quita la foto actual.
 * - `onConverted`: una foto del iPhone (HEIC/HEIF) se convierte aquí, en el navegador, y
 *   el formulario envía la convertida en lugar de la elegida (`null`: se envía la elegida).
 */
export function AvatarField({
  name,
  path,
  serverError,
  onValidity,
  savedKey,
  removeFormId,
  onConverted,
}: {
  name: string;
  path: string | null;
  serverError?: string;
  onValidity: (error: string | null) => void;
  savedKey: number;
  removeFormId: string;
  onConverted: (file: File | null) => void;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  const [clientError, setClientError] = useState<string | null>(null);
  const [picked, setPicked] = useState(false);
  const [preparing, setPreparing] = useState(false);
  // Cada elección tiene su número: si se elige otra foto mientras se convierte, la anterior se descarta.
  const pickRef = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);
  // Guardado: la foto nueva ya viene del servidor; se limpia la elegida.
  useEffect(() => {
    if (savedKey === 0) return;
    setPreview(null);
    setPicked(false);
    onConverted(null);
    if (inputRef.current) inputRef.current.value = "";
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al guardar
  }, [savedKey]);

  function clear() {
    if (inputRef.current) inputRef.current.value = "";
    setPreview(null);
    setPicked(false);
    setPreparing(false);
    setClientError(null);
    onValidity(null);
    onConverted(null);
    pickRef.current += 1;
  }

  function reject(message: string) {
    // El fichero sigue elegido y marcado en rojo: el formulario no se envía hasta cambiarlo o quitarlo.
    setClientError(message);
    setPreview(null);
    onValidity(message);
  }

  function accept(file: File) {
    const result = avatarFileSchema.safeParse(file);
    if (!result.success) return reject(result.error.issues[0]?.message ?? "Imagen no válida");
    setClientError(null);
    onValidity(null);
    setPreview(URL.createObjectURL(file));
  }

  /** Foto del iPhone: se convierte aquí con la misma calidad que las demás fotos, y se envía la convertida. */
  async function convert(file: File, pick: number) {
    if (file.size > HEIC_MAX_INPUT_BYTES) return reject("La foto pesa más de 15 MB. Prueba con otra.");
    setPreparing(true);
    setClientError(null);
    setPreview(null);
    onValidity(AVATAR_PREPARING);
    let converted: File | null = null;
    try {
      converted = new File([await compressImage(file)], "avatar.webp", { type: "image/webp" });
    } catch {
      // Se dice abajo, con un mensaje claro.
    }
    if (pick !== pickRef.current) return;
    setPreparing(false);
    if (!converted) return reject(PHOTO_UNREADABLE);
    onConverted(converted);
    accept(converted);
  }

  const error = clientError ?? serverError;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-4">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- previsualización local (blob:)
          <img src={preview} alt="Previsualización de tu nueva foto" className="size-28 rounded-full border border-border object-cover" />
        ) : (
          <Avatar name={name} path={path} size="lg" />
        )}
        {path && !picked ? (
          <button type="submit" form={removeFormId} className="text-sm font-medium text-red-700 underline dark:text-red-400">
            Quitar foto
          </button>
        ) : null}
        {picked ? (
          <button type="button" onClick={clear} className="text-sm font-medium text-brand underline">
            No cambiar la foto
          </button>
        ) : null}
      </div>

      <div className="space-y-1">
        <label htmlFor="avatar" className="block text-sm font-medium">
          Foto de perfil
        </label>
        <input
          ref={inputRef}
          id="avatar"
          name="avatar"
          type="file"
          accept={PHOTO_ACCEPT}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "avatar-error" : "avatar-hint"}
          className="block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-brand-soft file:px-3 file:py-2 file:font-medium file:text-brand"
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            if (!file) return clear();
            setPicked(true);
            onConverted(null);
            const pick = (pickRef.current += 1);
            if (isHeicFile(file)) return void convert(file, pick);
            setPreparing(false);
            accept(file);
          }}
        />
        {error ? (
          <p id="avatar-error" role="alert" className="text-sm text-red-700 dark:text-red-400">
            {error}
          </p>
        ) : (
          <p id="avatar-hint" className="text-sm text-muted">
            {preparing
              ? "Preparando la foto…"
              : picked
                ? "Se guardará al pulsar «Guardar perfil»."
                : "JPG, PNG o WebP de hasta 2 MB, o una foto del iPhone (HEIC). Una foto clara de tu cara genera más confianza."}
          </p>
        )}
      </div>
    </div>
  );
}
