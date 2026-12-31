import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { MoveOutDraft, MoveOutSign } from "@/components/contracts/move-out-forms";
import { PrintButton } from "@/components/contracts/print-button";
import { getCurrentUser } from "@/lib/auth";
import { getContract } from "@/lib/contracts/queries";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Acta de salida", robots: { index: false } };

const when = new Intl.DateTimeFormat("es-ES", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Madrid" });

export default async function MoveOutPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const user = await getCurrentUser();
  if (!user) redirect(`/entrar?next=/contratos/${id}/acta`);
  const c = await getContract(id);
  if (!c || c.status !== "signed" || (user.id !== c.landlord_id && user.id !== c.tenant_id)) notFound();

  const supabase = await createClient();
  const { data: record, error } = await supabase.from("move_out_records").select("*").eq("contract_id", id).maybeSingle();
  if (error) throw error;
  const isLandlord = user.id === c.landlord_id;
  const terms = (c.terms ?? {}) as Record<string, unknown>;
  const myName = String((isLandlord ? terms.landlord_name : terms.tenant_name) ?? "");
  const signed = record ? [record.landlord_signed_at, record.tenant_signed_at] : [null, null];
  const closed = signed.every(Boolean);
  const mine = isLandlord ? signed[0] : signed[1];

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-8">
      <div className="print:hidden">
        <Link href={`/contratos/${id}`} className="text-sm font-semibold text-brand underline">
          Volver al contrato
        </Link>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight">Acta de salida</h1>
        <p className="text-sm text-muted">
          Deja por escrito, firmado por las dos partes, cuándo se entregan las llaves y cómo queda la vivienda. Borrador pendiente de revisión legal; no es
          asesoría jurídica. Haced también el inventario de salida, con fotos.
        </p>
      </div>

      {record ? (
        <article className="space-y-4 rounded-3xl border border-border p-5 text-sm print:border-0 print:p-0">
          <p className="whitespace-pre-wrap">{record.document_text}</p>
          <p>
            Firma de la parte arrendadora: {record.landlord_signed_at ? `${record.landlord_signed_name} · ${when.format(new Date(record.landlord_signed_at))}` : "pendiente"}
            <br />
            Firma de la parte arrendataria: {record.tenant_signed_at ? `${record.tenant_signed_name} · ${when.format(new Date(record.tenant_signed_at))}` : "pendiente"}
          </p>
          <p className="break-all text-xs text-muted">Huella del acta (SHA-256): {record.document_hash}</p>
        </article>
      ) : null}

      {closed ? (
        <PrintButton />
      ) : (
        <>
          {record && !mine ? <MoveOutSign contractId={id} hash={record.document_hash} expectedName={myName} /> : null}
          {mine ? (
            <p role="status" className="font-semibold">
              Ya has firmado. Falta que firme la otra parte.
            </p>
          ) : null}
          <MoveOutDraft contractId={id} keysOn={record?.keys_on ?? ""} state={record?.dwelling_state ?? ""} hasSignatures={signed.some(Boolean)} />
        </>
      )}
    </div>
  );
}
