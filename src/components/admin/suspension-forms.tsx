"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";

import { liftSuspension, suspendAccount } from "@/app/admin/actions";
import { inputClass } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { initialFormState } from "@/lib/forms";

export function SuspendForm({ initialProfile = "" }: { initialProfile?: string }) {
  const [state, action, pending] = useActionState(suspendAccount, initialFormState);
  const router = useRouter();
  useEffect(() => {
    if (state.status === "success") router.refresh();
  }, [state, router]);

  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!window.confirm("¿Suspender esta cuenta? Sus anuncios dejan de verse y no podrá escribir ni firmar. Recibirá el motivo.")) e.preventDefault();
      }}
      className="space-y-2 rounded-2xl border border-border bg-background p-4"
    >
      <FormAlert state={state} />
      <label htmlFor="suspend-profile" className="block text-sm font-medium">
        Enlace al perfil
      </label>
      <input id="suspend-profile" name="profile" defaultValue={initialProfile} className={inputClass} required />
      <label htmlFor="suspend-reason" className="block text-sm font-medium">
        Motivo (se le envía a la persona)
      </label>
      <textarea id="suspend-reason" name="reason" rows={3} minLength={10} maxLength={1000} className={inputClass} required />
      <button disabled={pending} className="rounded-full bg-red-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-60">
        Suspender cuenta
      </button>
    </form>
  );
}

export function LiftForm({ userId }: { userId: string }) {
  const [state, action, pending] = useActionState(liftSuspension, initialFormState);
  const router = useRouter();
  useEffect(() => {
    if (state.status === "success") router.refresh();
  }, [state, router]);
  if (state.status === "success") return <FormAlert state={state} />;

  return (
    <form action={action} className="space-y-2">
      <FormAlert state={state} />
      <input type="hidden" name="userId" value={userId} />
      <label htmlFor={`lift-${userId}`} className="block text-sm font-medium">
        Por qué se levanta
      </label>
      <input id={`lift-${userId}`} name="note" className={inputClass} required />
      <button disabled={pending} className="rounded-full border border-border px-3 py-1.5 text-sm font-medium disabled:opacity-60">
        Levantar la suspensión
      </button>
    </form>
  );
}
