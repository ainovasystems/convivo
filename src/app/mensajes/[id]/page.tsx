import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { ChatThread } from "@/components/conversations/chat-thread";
import { InterestActions } from "@/components/conversations/interest-actions";
import { SafetyActions } from "@/components/conversations/safety-actions";
import { StaysPanel } from "@/components/conversations/stays-panel";
import { createContractDraft } from "@/app/contratos/actions";
import { Avatar } from "@/components/profile/avatar";
import { getCurrentUser } from "@/lib/auth";
import { contractAvailability } from "@/lib/contracts/availability";
import { getContractForInterest } from "@/lib/contracts/queries";
import { madridToday } from "@/lib/contracts/deposit-tracking";
import { getConversation } from "@/lib/conversations/queries";
import { DECLINED_GUEST_TEXT } from "@/lib/conversations/schema";
import { INTEREST_STATUS_LABELS, interestActions } from "@/lib/conversations/state";

export const metadata: Metadata = { title: "Conversación", robots: { index: false } };

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/entrar?next=/mensajes/${id}`);
  if (!z.uuid().safeParse(id).success) notFound();

  const conversation = await getConversation(id);
  if (!conversation?.interest.listing) notFound();
  const { interest, messages, stays, closed, blockedByMe } = conversation;
  const listing = interest.listing!;
  const role = listing.owner_id === user.id ? "owner" : "guest";
  const other = role === "owner" ? interest.guest : listing.owner;
  // Con un bloqueo (en cualquier dirección) la conversación está cerrada: no se
  // escribe ni se empiezan estancias o contratos nuevos. Lo ya firmado sigue igual.
  const actions = interestActions(interest.status, role).filter((a) => !closed || a === "withdraw");
  const contract = listing.kind !== "seeking" ? await getContractForInterest(interest.id) : null;
  const availability = listing.kind !== "seeking" ? contractAvailability(listing.kind, listing.province) : null;

  const names: Record<string, string> = {};
  if (interest.guest) names[interest.guest.id] = interest.guest.display_name;
  if (listing.owner) names[listing.owner.id] = listing.owner.display_name;

  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-6 sm:py-10">
      <Link href="/mensajes" className="text-sm font-medium text-brand underline">
        ← Todas las conversaciones
      </Link>
      <header className="flex items-start gap-3">
        <Avatar name={other?.display_name ?? "?"} path={other?.avatar_path ?? null} size="md" />
        <div className="min-w-0 space-y-1">
          <h1 className="text-xl font-bold tracking-tight">
            {other ? (
              <Link href={`/perfil/${other.id}`} className="hover:text-brand">
                {other.display_name}
              </Link>
            ) : (
              "Conversación"
            )}
          </h1>
          <p className="text-sm text-muted">
            Sobre{" "}
            <Link href={`/anuncios/${listing.id}`} className="font-medium text-foreground underline">
              {listing.title}
            </Link>{" "}
            · Interés <strong>{INTEREST_STATUS_LABELS[interest.status].toLowerCase()}</strong>
          </p>
        </div>
      </header>

      <InterestActions interestId={interest.id} actions={actions} />

      {interest.status === "accepted" && role === "guest" ? (
        // Nota: si el cambio llega por Realtime, ChatThread muestra su propio aviso.
        <p className="rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-100">
          {listing.owner?.display_name} ha aceptado tu interés: ya puedes ver la{" "}
          <Link href={`/anuncios/${listing.id}`} className="font-medium underline">
            dirección exacta en el anuncio
          </Link>
          .
        </p>
      ) : null}

      {interest.status === "declined" && role === "guest" ? (
        <p role="status" data-testid="declined-notice" className="rounded-xl border border-border bg-surface px-3 py-2 text-sm">
          <strong>{listing.owner?.display_name ?? "El anunciante"} ha rechazado tu interés.</strong> {DECLINED_GUEST_TEXT}{" "}
          <Link href="/anuncios" className="font-medium text-brand underline">
            Buscar otros anuncios
          </Link>
        </p>
      ) : null}

      <ChatThread
        interestId={interest.id}
        currentUserId={user.id}
        names={names}
        initialMessages={messages}
        canWrite={actions.includes("message")}
        isGuest={role === "guest"}
        listingId={listing.id}
        serverStatus={interest.status}
        signNotice={role === "guest" && Boolean(availability?.available) && contract?.status !== "signed"}
      />

      {listing.kind !== "seeking" && (interest.status === "accepted" || contract) ? (
        <section aria-label="Contrato" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface p-4">
          <p className="text-sm">
            {contract?.status === "signed"
              ? "Contrato firmado por las dos partes."
              : contract?.status === "sent"
                ? "Hay un contrato pendiente de firma."
                : contract?.status === "draft"
                  ? role === "owner"
                    ? "Tienes un borrador de contrato a medias."
                    : `${listing.owner?.display_name} está preparando el contrato.`
                  : availability && !availability.available
                    ? availability.message
                    : role === "owner"
                      ? "¿Os habéis puesto de acuerdo? Prepara el contrato y firmadlo aquí: la estancia quedará confirmada."
                      : "Cuando os pongáis de acuerdo, el anunciante podrá enviarte el contrato para firmarlo aquí."}
          </p>
          {contract && (contract.status !== "draft" || role === "owner") ? (
            <Link href={`/contratos/${contract.id}`} className="rounded-full bg-brand px-4 py-2 text-sm font-bold text-brand-foreground">
              Ver contrato
            </Link>
          ) : !contract && role === "owner" && interest.status === "accepted" && availability?.available && !closed ? (
            <form action={createContractDraft}>
              <input type="hidden" name="interestId" value={interest.id} />
              <button className="rounded-full bg-brand px-4 py-2 text-sm font-bold text-brand-foreground">Preparar contrato</button>
            </form>
          ) : null}
        </section>
      ) : null}

      {listing.kind !== "seeking" && (interest.status === "accepted" || stays.length) ? (
        <StaysPanel
          interestId={interest.id}
          currentUserId={user.id}
          listingKind={listing.kind}
          canPropose={actions.includes("propose_stay")}
          stays={stays}
          names={names}
          today={madridToday()}
        />
      ) : null}

      {other ? <SafetyActions interestId={interest.id} otherName={other.display_name} blockedByMe={blockedByMe} /> : null}
    </div>
  );
}
