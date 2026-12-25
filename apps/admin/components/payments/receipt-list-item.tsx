"use client";

import { AlertTriangle, Lock, MessageCircle, UserCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatIQD } from "@/lib/format";
import { receiptRepeat, type TopupQueueItem } from "@/lib/topup-queue";
import { ToneChip } from "@/components/shared/kit";
import { ReceiptWaitChip } from "@/components/payments/receipt-wait-chip";
import { useT } from "@/lib/console-lang";

const MARK = "px-2 py-0.5";

/** One line of the receipts list, a waiting one or one to look at again. The open one's mark stands clear of the card's round corners. */
export const receiptLineClass = (open: boolean) =>
  cn(
    "relative flex w-full flex-col gap-1.5 px-4 py-3 text-left transition-colors",
    open
      ? "bg-foreground/[0.06] before:absolute before:inset-y-3 before:left-1.5 before:w-[3px] before:rounded-full before:bg-foreground"
      : "hover:bg-foreground/[0.03]",
  );

interface ReceiptListItemProps {
  row: TopupQueueItem;
  open: boolean;
  myId: string | null;
  now: number;
  onOpen: () => void;
}

/** One waiting receipt in the list: the shop, the amount, how long it waits, and what to know before opening it. */
export function ReceiptListItem({ row, open, myId, now, onOpen }: ReceiptListItemProps) {
  const t = useT();
  const name = row.business_name ?? t("Shop", "متجر");
  const repeat = receiptRepeat(row);
  return (
    <button type="button" onClick={onOpen} aria-current={open} className={receiptLineClass(open)}>
      <span className="name-dir block w-full truncate text-sm font-semibold text-foreground" title={name}>
        {name}
      </span>
      <span className="flex w-full items-center justify-between gap-2">
        <bdi className="text-sm tabular-nums text-foreground">{formatIQD(row.amount_iqd)}</bdi>
        <ReceiptWaitChip createdAt={row.created_at} now={now} />
      </span>
      <span className="flex flex-wrap gap-1.5 empty:hidden">
        {repeat && (
          <ToneChip tone={repeat === "credited" ? "red" : "amber"} icon={AlertTriangle} className={MARK}>
            {repeat === "credited" ? t("Already added", "انضاف من قبل") : t("Repeat", "مكرر")}
          </ToneChip>
        )}
        {row.asked && (
          <ToneChip tone="blue" icon={MessageCircle} className={MARK}>
            {t("Asked", "سألناه")}
          </ToneChip>
        )}
        {row.billing?.locked && (
          <ToneChip tone="amber" icon={Lock} className={MARK}>
            {t("Shop locked", "المتجر مقفول")}
          </ToneChip>
        )}
        {row.claimed_by && (
          <ToneChip tone={row.claimed_by === myId ? "green" : "grey"} icon={UserCheck} className={MARK}>
            <bdi>{row.claimed_by === myId ? t("You", "إنت") : (row.claimed_name ?? t("A colleague", "زميل"))}</bdi>
          </ToneChip>
        )}
      </span>
    </button>
  );
}
