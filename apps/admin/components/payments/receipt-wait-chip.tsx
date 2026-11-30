"use client";

import { Clock } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDayTime } from "@/lib/format";
import { receiptWait } from "@/lib/topup-queue";
import { waitTone } from "@/lib/wait-tone";

/**
 * How long a receipt has waited for the team, counted in support hours as a
 * support chat is: amber at 5 minutes, red at 15. `now` is the page's live
 * tick, so the chip moves on without a new read.
 */
export function ReceiptWaitChip({ createdAt, now }: { createdAt: string; now: number }) {
  const wait = receiptWait(createdAt, now);
  return (
    <span
      title={`Sent ${formatDayTime(createdAt, new Date(now))}. Counted in support hours, 9 AM to midnight Baghdad.`}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums",
        waitTone(wait.minutes),
      )}
      data-testid="receipt-wait"
    >
      <Clock className="h-3 w-3" />
      {wait.label}
    </span>
  );
}
