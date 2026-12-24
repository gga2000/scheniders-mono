"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Hand, Loader2, UserCheck } from "lucide-react";
import { z } from "zod";
import { formatWhen } from "@/lib/format";
import { failureOf, sendJson } from "@/lib/send-json";
import { TOPUP_QUEUE_KEY, type TopupQueueItem } from "@/lib/topup-queue";
import { useTopupRowPatch } from "@/hooks/use-topup-row-patch";
import { useAskIds } from "@/hooks/use-ask-ids";
import { useConsoleLang, useT } from "@/lib/console-lang";

const claimAnswerSchema = z.object({
  claimed_by: z.string().uuid(),
  claimed_name: z.string().nullable(),
  claimed_at: z.string().nullable(),
});

/** Claiming again changes nothing, so a lost answer may just be pressed again. */
const CLAIM_UNSURE = "No answer came back, so this receipt may be yours now. Pressing again is safe.";
const CLAIM_UNSURE_AR = "ما رجع جواب، فممكن هذا الوصل صار عندك. تكدر تدوس مرة ثانية بأمان.";

/**
 * Who is checking a receipt (money desk q1): "I'll check it", or the
 * colleague's name with Take over, confirmed in one step. Both are logged on
 * the shop. A colleague who took it first is named by the server's 409, and
 * the list is read again.
 */
export function ReceiptClaim({
  row,
  myId,
  canClaim,
  now,
}: {
  row: TopupQueueItem;
  myId: string | null;
  canClaim: boolean;
  now: number;
}) {
  const t = useT();
  const lang = useConsoleLang();
  const unsure = t(CLAIM_UNSURE, CLAIM_UNSURE_AR);
  const queryClient = useQueryClient();
  const patchRow = useTopupRowPatch();
  const [confirming, setConfirming] = useState(false);
  // One id per press, kept until it goes through: a press again after a lost answer logs once.
  const pressIds = useAskIds();
  const claim = useMutation({
    mutationFn: async (takeOver: boolean) => {
      const { key, id } = pressIds.askId(["claim", row.id, takeOver]);
      const answer = await sendJson(
        `/api/wallet-topup-requests/${row.id}/claim`,
        { take_over: takeOver, request_id: id },
        "POST",
        unsure,
      );
      if (!answer.ok) throw failureOf(answer.status, answer.data, t("Could not claim the receipt.", "ما كدرنا ناخذ الوصل."), unsure);
      pressIds.done(key);
      return claimAnswerSchema.parse(answer.data);
    },
    onSuccess: (claimed) => {
      setConfirming(false);
      patchRow(row.id, () => claimed);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: TOPUP_QUEUE_KEY });
    },
  });

  // A claim whose staff login was removed (claimed_by cleared) holds nobody: it can be claimed again.
  const claimed = row.claimed_by !== null;
  const mine = claimed && row.claimed_by === myId;
  const holder = row.claimed_name ?? t("A colleague", "زميل");
  const since = row.claimed_at ? ` · ${formatWhen(row.claimed_at, new Date(now), lang)}` : "";
  const failed = claim.isError && <p className="text-xs text-[var(--ink-red)]">{claim.error.message}</p>;

  if (mine) {
    return (
      <p className="inline-flex items-center gap-1 rounded-full bg-emerald-600/10 px-2 py-0.5 text-xs font-semibold text-[var(--ink-green)]" data-testid="receipt-claim">
        <UserCheck className="h-3 w-3 shrink-0" />
        {t("You are checking this", "إنت دتشوف هذا")}{since}
      </p>
    );
  }

  if (claimed) {
    return (
      <div className="space-y-1" data-testid="receipt-claim">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2 py-0.5 text-xs font-semibold text-[var(--ink-blue)]">
            <UserCheck className="h-3 w-3 shrink-0" />
            <span className="name-dir"><bdi>{holder}</bdi> {t("is checking", "ديشوفه")}{since}</span>
          </span>
          {canClaim && !confirming && (
            <button
              type="button"
              onClick={() => setConfirming(true)}
              className="rounded-lg border border-[var(--card-border)] px-2.5 py-1 text-xs font-semibold hover:bg-foreground/5"
            >
              {t("Take over", "استلمه")}
            </button>
          )}
        </div>
        {confirming && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="name-dir text-xs font-semibold text-foreground">
              {t("Take over from", "تستلمه من")} <bdi>{holder}</bdi>
              {t("?", "؟")}
            </span>
            <button type="button" onClick={() => setConfirming(false)} className="rounded-lg border border-[var(--card-border)] px-2.5 py-1 text-xs">
              {t("Back", "رجوع")}
            </button>
            <button
              type="button"
              disabled={claim.isPending}
              onClick={() => claim.mutate(true)}
              className="inline-flex items-center gap-1 rounded-lg bg-foreground px-2.5 py-1 text-xs font-semibold text-background disabled:opacity-50"
            >
              {claim.isPending && <Loader2 className="h-3 w-3 animate-spin" />}
              {t("Yes, take over", "إي، استلمه")}
            </button>
          </div>
        )}
        {failed}
      </div>
    );
  }

  if (!canClaim) return null;
  return (
    <div className="space-y-1" data-testid="receipt-claim">
      <button
        type="button"
        disabled={claim.isPending}
        onClick={() => claim.mutate(false)}
        className="inline-flex items-center gap-1 rounded-lg border border-[var(--card-border)] px-2.5 py-1 text-xs font-semibold hover:bg-foreground/5 disabled:opacity-50"
      >
        {claim.isPending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Hand className="h-3 w-3" />}
        {t("I'll check it", "آني أشوفه")}
      </button>
      {failed}
    </div>
  );
}
