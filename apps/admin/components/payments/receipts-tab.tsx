"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { Check, Loader2 } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { useLiveTick } from "@/hooks/use-live-tick";
import { hasPermission } from "@/lib/admin-permissions";
import { LoadError } from "@/components/shared/load-error";
import { StaleLine } from "@/components/shared/stale-line";
import { okOrLoadFailure, pollEvery } from "@/lib/load-failure";
import { TOPUP_QUEUE_KEY, topupQueueItemSchema } from "@/lib/topup-queue";
import { ReceiptRow } from "@/components/payments/receipt-row";

const responseSchema = z.object({ requests: z.array(topupQueueItemSchema) });

/**
 * Receipts (Fermi B3, money desk q1-q5): shops pay us by Qi or Zain Cash
 * transfer and upload the receipt. Staff check the money arrived, then add
 * what came in to the shop's wallet (a payment that covers the plan opens a
 * locked shop at once, a paused one once its pause lifts, unless its renewal
 * is off: then no money opens it, and its row says so), or refuse and say
 * why; the shop reads the reason and can send again. The bell reads the same
 * queue (TOPUP_QUEUE_KEY).
 */
export function ReceiptsTab() {
  const { role, user } = useAdminAuth();
  const canDecide = role ? hasPermission(role, "check_payments") : false;
  const canAddMore = role ? hasPermission(role, "top_up_wallet") : false;
  const now = useLiveTick(30_000);
  const pageRead = useQuery({
    queryKey: TOPUP_QUEUE_KEY,
    queryFn: async () => {
      const res = okOrLoadFailure(await adminFetch("/api/wallet-topup-requests"), "the payments");
      return responseSchema.parse(await res.json()).requests;
    },
    refetchInterval: pollEvery(60_000),
  });
  const { data, error, isLoading, isError, isFetching, refetch } = pageRead;

  if (isError && !data) {
    return <LoadError compact what="the payments" shows="list" onRetry={() => refetch()} retrying={isFetching} error={error} />;
  }

  return (
    <div className="space-y-3">
      <p className="text-[13px] text-foreground/70 max-w-2xl">
        Shops paid us by transfer and sent the receipt. Check the money arrived, then add what came in. A payment that
        covers the plan opens a locked shop at once, or a paused one once its pause lifts, unless its renewal is off (its
        row says so). Refuse with a reason and the shop can send again.
      </p>
      <StaleLine read={pageRead} what="the payments" kept="list" />

      {isLoading ? (
        <div className="flex items-center justify-center py-16 text-foreground/70">
          <Loader2 className="w-5 h-5 animate-spin" />
        </div>
      ) : data && data.length > 0 ? (
        <div className="space-y-3" data-testid="payments-list">
          {data.map((row) => (
            <ReceiptRow key={row.id} row={row} canDecide={canDecide} canAddMore={canAddMore} myId={user?.id ?? null} now={now} />
          ))}
        </div>
      ) : (
        <div className="pastel-card flex flex-col items-center gap-2 py-14 text-center" data-testid="payments-empty">
          <Check className="w-6 h-6 text-[var(--ink-green)]" />
          <p className="text-sm font-semibold text-foreground">No receipts waiting</p>
          <p className="text-xs text-foreground/70">New receipts show up here and in the bell.</p>
        </div>
      )}
    </div>
  );
}
