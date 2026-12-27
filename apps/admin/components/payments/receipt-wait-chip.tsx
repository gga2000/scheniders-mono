"use client";

import { Clock } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDayTime } from "@/lib/format";
import { receiptWait } from "@/lib/topup-queue";
import { calmWaitInk, isLateWait, waitTone } from "@/lib/wait-tone";
import { useConsoleLang, useT } from "@/lib/console-lang";

/**
 * How long a receipt has waited for the team, counted as a support chat is:
 * amber at 5 minutes, red at 15. `now` is the page's live
 * tick, so the chip moves on without a new read. `lateOnly` keeps the label
 * for a late one, words for the rest.
 */
export function ReceiptWaitChip({ createdAt, now, lateOnly = false }: { createdAt: string; now: number; lateOnly?: boolean }) {
  const t = useT();
  const lang = useConsoleLang();
  const wait = receiptWait(createdAt, now, lang);
  const sent = formatDayTime(createdAt, new Date(now), lang);
  return (
    <span
      title={t(
        `Sent ${sent}. One sent at night starts waiting at 9 AM.`,
        `انرسل ${sent}. الوصل اللي ينرسل بالليل يبدي ينتظر من 9 الصبح.`,
      )}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-semibold tabular-nums",
        lateOnly && !isLateWait(wait.minutes)
          ? calmWaitInk(wait.minutes)
          : cn("rounded-full", lateOnly ? "h-6 px-2.5" : "px-2 py-0.5", waitTone(wait.minutes)),
      )}
      data-testid="receipt-wait"
    >
      {!lateOnly && <Clock className="h-3 w-3" aria-hidden="true" />}
      <span className="name-dir">{wait.label}</span>
    </span>
  );
}
