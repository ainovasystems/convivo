"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { unblockUser } from "@/app/cuenta/actions";

type Blocked = { id: string; name: string; since: string };

/** Personas bloqueadas, con «Desbloquear» (auditoría 4B, menor 17). `since` ya viene formateada. */
export function BlockedList({ blocked }: { blocked: Blocked[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const unblock = (id: string) => {
    setError(null);
    start(async () => {
      const r = await unblockUser(id);
      if (r.status === "error") setError(r.message ?? "No se ha podido desbloquear.");
      else router.refresh();
    });
  };

  if (!blocked.length) return <p className="text-sm text-muted">No has bloqueado a nadie.</p>;
  return (
    <>
      <ul className="divide-y divide-border">
        {blocked.map((b) => (
          <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <p>
              <span className="font-semibold">{b.name}</span> <span className="text-sm text-muted">· desde el {b.since}</span>
            </p>
            <button
              type="button"
              disabled={pending}
              onClick={() => unblock(b.id)}
              aria-label={`Desbloquear a ${b.name}`}
              className="rounded-full border border-border px-4 py-2 text-sm font-medium hover:border-brand disabled:opacity-50"
            >
              Desbloquear
            </button>
          </li>
        ))}
      </ul>
      {error ? (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      ) : null}
    </>
  );
}
