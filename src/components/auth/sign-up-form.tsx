"use client";

import Link from "next/link";
import { useActionState } from "react";

import { signUp } from "@/app/(auth)/actions";
import { FormAlert } from "@/components/ui/form-alert";
import { TextField } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { initialFormState } from "@/lib/forms";
import { useClientValidation } from "@/lib/use-client-validation";
import { SIGN_UP_EXISTING_HINT, signUpSchema } from "@/lib/validation/auth";

export function SignUpForm({ canal }: { canal?: string }) {
  const [state, action] = useActionState(signUp, initialFormState);
  const { clientErrors, onSubmit } = useClientValidation(signUpSchema);
  const errors = { ...state.errors, ...clientErrors };

  // Mismo mensaje tenga o no cuenta ese email: quien ya la tenía sale por «Entrar» o por recuperar la contraseña.
  if (state.status === "success") {
    return (
      <div className="space-y-4">
        <FormAlert state={state} />
        <p className="text-sm text-muted">
          {SIGN_UP_EXISTING_HINT}{" "}
          <Link href="/entrar" className="font-medium text-brand underline">
            entra desde aquí
          </Link>{" "}
          o pulsa{" "}
          <Link href="/recuperar" className="font-medium text-brand underline">
            ¿Olvidaste tu contraseña?
          </Link>
        </p>
        <p className="text-sm text-muted">Si no lo ves en unos minutos, mira en la carpeta de spam.</p>
      </div>
    );
  }

  return (
    <form action={action} onSubmit={onSubmit} noValidate className="space-y-4">
      {canal ? <input type="hidden" name="canal" value={canal} /> : null}
      <FormAlert state={state} />
      <TextField
        id="displayName"
        label="Nombre"
        autoComplete="given-name"
        defaultValue={state.values?.displayName}
        required
        maxLength={60}
        hint="Es el nombre que verán los demás. Puedes usar solo tu nombre de pila."
        error={errors.displayName}
      />
      <TextField id="email" label="Email" type="email" autoComplete="email" required defaultValue={state.values?.email} error={errors.email} />
      <TextField
        id="password"
        label="Contraseña"
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        hint="Mínimo 8 caracteres."
        error={errors.password}
      />
      <div className="space-y-1">
        <div className="flex items-start gap-2">
          <input
            id="isAdult"
            name="isAdult"
            type="checkbox"
            required
            // Tras un error del servidor el formulario se vacía: se vuelve a marcar lo que estaba marcado.
            defaultChecked={state.values?.isAdult === "on"}
            className="mt-1 size-4 accent-[var(--brand)]"
            aria-invalid={errors.isAdult ? true : undefined}
            aria-describedby={errors.isAdult ? "isAdult-error" : undefined}
          />
          <label htmlFor="isAdult" className="text-sm">
            Tengo 18 años o más.
          </label>
        </div>
        {errors.isAdult ? (
          <p id="isAdult-error" className="text-sm text-red-700 dark:text-red-400">
            {errors.isAdult}
          </p>
        ) : null}
      </div>
      <div className="space-y-1">
        <div className="flex items-start gap-2">
          <input
            id="acceptTerms"
            name="acceptTerms"
            type="checkbox"
            required
            defaultChecked={state.values?.acceptTerms === "on"}
            className="mt-1 size-4 accent-[var(--brand)]"
            aria-invalid={errors.acceptTerms ? true : undefined}
            aria-describedby={errors.acceptTerms ? "acceptTerms-error" : undefined}
          />
          <label htmlFor="acceptTerms" className="text-sm">
            Acepto las{" "}
            <Link href="/terminos" target="_blank" className="font-semibold text-brand underline">
              condiciones de uso
            </Link>{" "}
            y la{" "}
            <Link href="/privacidad" target="_blank" className="font-semibold text-brand underline">
              política de privacidad
            </Link>
            .
          </label>
        </div>
        {errors.acceptTerms ? (
          <p id="acceptTerms-error" className="text-sm text-red-700 dark:text-red-400">
            {errors.acceptTerms}
          </p>
        ) : null}
      </div>
      <SubmitButton pendingText="Creando cuenta…">Crear cuenta</SubmitButton>
      <p className="text-sm text-muted">
        ¿Ya tienes cuenta?{" "}
        <Link href="/entrar" className="font-medium text-brand underline">
          Entra
        </Link>
      </p>
    </form>
  );
}
