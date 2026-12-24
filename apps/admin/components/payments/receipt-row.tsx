"use client";

import Link from "next/link";
import { AlertTriangle, Lock } from "lucide-react";
import { formatIQD, formatWhen } from "@/lib/format";
import { billingLine, lockedChip, topupWarnings, type TopupQueueItem } from "@/lib/topup-queue";
import { ReceiptFile } from "@/components/payments/receipt-file";
import { ReceiptReadFacts } from "@/components/payments/receipt-read-facts";
import { ReceiptDecision } from "@/components/payments/receipt-decision";
import { ReceiptWaitChip } from "@/components/payments/receipt-wait-chip";
import { ReceiptClaim } from "@/components/payments/receipt-claim";
import { ReceiptNotes } from "@/components/payments/receipt-notes";
import { ReceiptTransferNumber } from "@/components/payments/receipt-transfer-number";
import { ReceiptAskShop } from "@/components/payments/receipt-ask-shop";
import { useConsoleLang, useT } from "@/lib/console-lang";
import type { ReceiptRead } from "@/lib/receipt-reads";

const METHOD_LABEL: Record<TopupQueueItem["method"], string> = { zain_cash: "Zain Cash", qi_card: "Qi Card" };

interface ReceiptRowProps {
  row: TopupQueueItem;
  /** The login may check receipts (check_payments): decide, claim, note, ask the shop. */
  canDecide: boolean;
  /** The login may top up wallets (super admins): approve above the shop's own figure. */
  canAddMore: boolean;
  /** The signed-in staff member, to tell their own claim from a colleague's. */
  myId: string | null;
  /** The page's live tick. */
  now: number;
  /** What was read off the photo, when the reader is on. */
  read?: ReceiptRead;
}

/** One receipt to check: the file, the shop and its billing, who is checking it, the team's notes and the decision. */
export function ReceiptRow({ row, canDecide, canAddMore, myId, now, read }: ReceiptRowProps) {
  const t = useT();
  const lang = useConsoleLang();
  const locked = lockedChip(row, lang);
  const warnings = topupWarnings(row, lang);
  return (
    <div className="pastel-card space-y-3 p-4" data-testid="payment-row">
      <div className="flex flex-wrap items-start gap-4">
        <ReceiptFile row={row} />
        <div className="min-w-[16rem] flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/merchants/${row.tenant_id}`} className="name-dir text-sm font-semibold text-foreground hover:underline">
              {row.business_name ?? t("Shop", "متجر")}
            </Link>
            {row.display_id && <span className="text-xs text-foreground/70 tabular-nums">#{row.display_id}</span>}
            <ReceiptWaitChip createdAt={row.created_at} now={now} />
          </div>
          <p className="flex flex-wrap items-baseline gap-x-1.5 text-sm text-foreground">
            <bdi className="font-bold tabular-nums">{formatIQD(row.amount_iqd)}</bdi>
            <span className="name-dir text-foreground/70">
              {t("by", "عن طريق")} {METHOD_LABEL[row.method]} · {t("sent", "انرسل")} {formatWhen(row.created_at, new Date(now), lang)}
            </span>
          </p>
          <p className="text-xs text-foreground/70">{billingLine(row, lang)}</p>
          {locked && (
            <p className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-[var(--ink-amber)]">
              <Lock className="w-3 h-3 shrink-0" />
              <span className="name-dir">{locked}</span>
            </p>
          )}
          {warnings.map((w) => (
            <p key={w} className="flex items-center gap-1 text-xs font-medium text-[var(--ink-red)]">
              <AlertTriangle className="w-3 h-3 shrink-0" />
              <span className="name-dir">{w}</span>
            </p>
          ))}
          {read && <ReceiptReadFacts read={read} />}
          <ReceiptClaim row={row} myId={myId} canClaim={canDecide} now={now} />
        </div>
        <ReceiptDecision row={row} canDecide={canDecide} canAddMore={canAddMore} />
      </div>
      <div className="grid gap-4 border-t border-[var(--card-border)] pt-3 md:grid-cols-[1fr_1fr_1.3fr]">
        <ReceiptNotes row={row} canWrite={canDecide} now={now} />
        <ReceiptTransferNumber key={row.transfer_no ?? "none"} row={row} canWrite={canDecide} now={now} />
        {canDecide && <ReceiptAskShop row={row} />}
      </div>
    </div>
  );
}
