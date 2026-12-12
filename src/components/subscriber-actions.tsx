"use client";

import { useState, useTransition } from "react";
import { setClientSuspension } from "@/app/actions/client-router";

interface SubscriberActionsProps {
  clientId: string;
  status: string;
  routerProfile?: string | null;
}

export function SubscriberActions({
  clientId,
  status,
  routerProfile,
}: SubscriberActionsProps) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const isSuspended = status.toUpperCase() === "SUSPENDED";
  const profile = routerProfile?.trim() || "default";

  function handleToggle(suspend: boolean) {
    setError(null);
    startTransition(async () => {
      try {
        await setClientSuspension(clientId, suspend, profile);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to update client status"
        );
      }
    });
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        {!isSuspended ? (
          <button
            type="button"
            disabled={isPending}
            onClick={() => handleToggle(true)}
            className="rounded bg-amber-600 px-3 py-1 text-xs font-medium text-white transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isPending ? "Suspending..." : "Suspend"}
          </button>
        ) : (
          <button
            type="button"
            disabled={isPending}
            onClick={() => handleToggle(false)}
            className="rounded bg-emerald-600 px-3 py-1 text-xs font-medium text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isPending ? "Restoring..." : "Restore"}
          </button>
        )}
      </div>
      {error ? <span className="text-xs text-red-400">{error}</span> : null}
    </div>
  );
}