import Link from "next/link";

import { Avatar } from "@/components/profile/avatar";
import { ReportForm, RespondForm, WithdrawalRequestForm } from "@/components/reviews/review-interactions";
import { Rating } from "@/components/ui/rating";
import type { ReceivedReview } from "@/lib/profile/queries";
import { COUNTS_LABEL, NOT_COUNTED_HINT, NOT_COUNTED_LABEL } from "@/lib/reviews/counting";
import { CRITERIA_LABELS, formatDate, REVIEW_HIDDEN_LABEL, REVIEW_HIDDEN_TEXT } from "@/lib/reviews/labels";
import { REGISTERED_LATE_HINT, REGISTERED_LATE_LABEL } from "@/lib/stays/past-dates";

type Viewer = {
  viewerId: string | null;
  respondentId: string;
  path: string;
  /** Fecha (ya formateada) de mi solicitud de retirada abierta, por reseña. Solo para las mías. */
  withdrawalPending?: Record<string, string>;
  /** Reseñas mías que están ocultas de forma cautelar: solo las veo yo. */
  hiddenReviewIds?: string[];
};

export function ReviewCard({ review, viewer }: { review: ReceivedReview; viewer?: Viewer }) {
  if (review.deleted_at) {
    return (
      <li className="rounded-2xl border border-dashed border-border p-4 text-sm text-muted">
        Reseña eliminada el {formatDate(review.deleted_at)}
        {review.deletion_reason ? <>. Motivo: «{review.deletion_reason}»</> : null}
      </li>
    );
  }

  const author = review.author;
  return (
    <li className="rounded-2xl border border-border bg-background p-4">
      <article className="space-y-3">
        <header className="flex items-center gap-3">
          {author ? <Avatar name={author.display_name} path={author.avatar_path} size="sm" /> : null}
          <div className="min-w-0">
            {author ? (
              <Link href={`/perfil/${author.id}`} className="font-medium hover:text-brand">
                {author.display_name}
              </Link>
            ) : (
              <span className="font-medium">Usuario eliminado</span>
            )}
            <p className="text-sm text-muted">
              <time dateTime={review.published_at}>{formatDate(review.published_at)}</time>
              {review.registered_late ? (
                <>
                  {" · "}
                  <span title={REGISTERED_LATE_HINT} data-testid="registered-late" className="rounded-full border border-border px-2 py-0.5 text-xs font-semibold">
                    {REGISTERED_LATE_LABEL}
                  </span>
                </>
              ) : null}
            </p>
          </div>
          {review.rating ? (
            <div className="ml-auto">
              <Rating value={review.rating} size="sm" />
            </div>
          ) : null}
        </header>
        {review.counts ? (
          <p className="text-xs font-semibold text-brand-strong" data-testid="review-counts">
            <span aria-hidden="true">✓ </span>
            {COUNTS_LABEL}
          </p>
        ) : (
          <p className="text-xs text-muted" data-testid="review-not-counted" title={NOT_COUNTED_HINT}>
            {NOT_COUNTED_LABEL}
          </p>
        )}
        {viewer?.hiddenReviewIds?.includes(review.id) ? (
          <p role="status" data-testid="review-hidden" className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <strong>{REVIEW_HIDDEN_LABEL}.</strong> {REVIEW_HIDDEN_TEXT}
          </p>
        ) : null}
        {review.body ? <p className="whitespace-pre-line">{review.body}</p> : null}
        {review.criteria ? (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
            {Object.entries(review.criteria).map(([key, value]) => (
              <div key={key} className="flex justify-between gap-2 sm:block">
                <dt className="text-muted">{CRITERIA_LABELS[key] ?? key}</dt>
                <dd className="font-medium">{value}/5</dd>
              </div>
            ))}
          </dl>
        ) : null}
        {review.response ? (
          <div className="ml-4 border-l-2 border-brand/40 pl-3 text-sm">
            <p className="font-medium">Respuesta de la persona reseñada</p>
            <p className="whitespace-pre-line text-muted">{review.response.body}</p>
          </div>
        ) : null}
        {viewer?.viewerId ? (
          <div className="flex flex-col gap-2">
            {viewer.viewerId === viewer.respondentId && !review.response ? (
              <RespondForm reviewId={review.id} path={viewer.path} />
            ) : null}
            {viewer.viewerId !== review.author?.id ? (
              <ReportForm reviewId={review.id} path={viewer.path} />
            ) : (
              <WithdrawalRequestForm reviewId={review.id} pendingSince={viewer.withdrawalPending?.[review.id] ?? null} />
            )}
          </div>
        ) : (
          // Sin cuenta también se puede notificar una reseña ilegal (DSA art. 16).
          <Link
            href={`/denunciar?url=${encodeURIComponent(viewer?.path ?? "/")}&resena=${review.id}`}
            className="self-start py-2 text-xs text-muted underline"
          >
            Notificar contenido ilegal
          </Link>
        )}
      </article>
    </li>
  );
}
