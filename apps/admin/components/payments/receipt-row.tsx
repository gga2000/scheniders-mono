"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, Lock } from "lucide-react";
import { formatIQD, formatWhen } from "@/lib/format";
import { billingLine, creditedRepeatsOf, lockedChip, METHOD_NAME, notCredited, topupWarnings, type TopupDecision, type TopupQueueItem } from "@/lib/topup-queue";
import { ReceiptFile } from "@/components/payments/receipt-file";
import { ReceiptReadFacts } from "@/components/payments/receipt-read-facts";
import { ReceiptDecision } from "@/components/payments/receipt-decision";
import { ReceiptClaim } from "@/components/payments/receipt-claim";
import { ReceiptNotes } from "@/components/payments/receipt-notes";
import { ReceiptRepeatPanel } from "@/components/payments/receipt-repeat-panel";
import { ReceiptTransferNumber } from "@/components/payments/receipt-transfer-number";
import { ReceiptAskShop } from "@/components/payments/receipt-ask-shop";
import { useConsoleLang, useT } from "@/lib/console-lang";
import type { ReceiptRead } from "@/lib/receipt-reads";
import { useTransferNumber } from "@/hooks/use-transfer-number";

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
  /** Where the reader is with the photo, null while it is off, and what it read. */
  photo: ReceiptRead["state"] | null;
  read?: ReceiptRead;
  /** This, `resting`, `gone`, `onDecided` and `onLeave` are the decision's (see ReceiptDecision). */
  shown: boolean;
  resting: boolean;
  gone: boolean;
  onDecided: (id: string, decision: TopupDecision | null) => Promise<void>;
  onLeave: () => void;
}

/**
 * The open receipt: its photo large beside everything the decision needs (the
 * shop and its billing, the transfer number, Add, Refuse and Ask), the team's
 * notes below.
 */
export function ReceiptRow({ row, canDecide, canAddMore, myId, now, photo, read, ...decision }: ReceiptRowProps) {
  const t = useT();
  const lang = useConsoleLang();
  const transfer = useTransferNumber(row);
  const locked = lockedChip(row, lang);
  const warnings = topupWarnings(canDecide ? { ...row, same_file: notCredited(row.same_file) } : row, lang);
  const repeats = canDecide ? creditedRepeatsOf(row) : [];
  const [changing, setChanging] = useState(false);
  // The number the reader read is saved, and stands in the photo's facts: its own box only comes back to change it.
  const stands = photo === "read" && row.transfer_no !== null && row.transfer_no === read?.transfer_no;
  const folded = stands && !changing && !transfer.unsaved;
  const name = row.business_name ?? t("Shop", "متجر");
  const part = "border-t border-[var(--card-border)] pt-2.5";
  return (
    <article className="pastel-card space-y-4 p-4" aria-label={name} data-testid="payment-row">
      <div className="grid gap-5 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div data-receipt-photo="" className="h-[max(26rem,calc(100vh-20rem))] md:sticky md:top-4">
          <ReceiptFile row={row} />
        </div>
        <div className="min-w-0 space-y-2.5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <Link href={`/merchants/${row.tenant_id}`} className="name-dir break-words text-[15px] font-semibold text-foreground hover:underline">
                {name}
              </Link>
              {row.display_id && <span className="text-xs text-foreground/70 tabular-nums">#{row.display_id}</span>}
            </div>
            <p className="flex flex-wrap items-baseline gap-x-2 text-[13px]">
              <bdi className="text-2xl font-bold tabular-nums text-foreground">{formatIQD(row.amount_iqd)}</bdi>
              <span className="name-dir text-foreground/70">
                {t("with", "عن طريق")} {METHOD_NAME[row.method]} · {t("sent", "انرسل")} {formatWhen(row.created_at, new Date(now), lang)}
              </span>
            </p>
            {/* Each part keeps its amount and "IQD" on one line. */}
            <p className="flex flex-wrap gap-x-1.5 text-xs text-foreground/70">
              {billingLine(row, lang).split(" · ").map((fact, at) => (
                <span key={fact} className="inline-flex gap-1.5">
                  {at > 0 && <span aria-hidden>·</span>}
                  <span className="name-dir">{fact}</span>
                </span>
              ))}
            </p>
            {locked && (
              <p className="flex w-fit items-start gap-1.5 rounded-lg bg-amber-500/15 px-2 py-1 text-xs font-semibold text-[var(--ink-amber)]">
                <Lock className="mt-0.5 h-3 w-3 shrink-0" />
                <span className="name-dir">{locked}</span>
              </p>
            )}
            {warnings.map((w) => (
              <p key={w} className="flex items-start gap-1.5 text-xs font-medium text-[var(--ink-red)]">
                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                <span className="name-dir">{w}</span>
              </p>
            ))}
            <ReceiptClaim row={row} myId={myId} canClaim={canDecide && !decision.gone} now={now} />
          </div>
          {/* Before anything else to read: this one may not be added like the others. */}
          {repeats.length > 0 && <ReceiptRepeatPanel repeats={repeats} canOverride={canAddMore} now={now} />}
          {photo && <ReceiptReadFacts state={photo} read={read} onChangeNumber={canDecide && folded ? () => setChanging(true) : undefined} />}
          <ReceiptTransferNumber row={row} transfer={transfer} canWrite={canDecide} now={now} folded={folded} focus={changing} className={part} />
          <div className={part}>
            <ReceiptDecision row={row} transfer={transfer} photo={photo} canDecide={canDecide} canAddMore={canAddMore} now={now} {...decision} />
          </div>
          {canDecide && (
            <div className={part}>
              <ReceiptAskShop row={row} now={now} />
            </div>
          )}
        </div>
      </div>
      <div className={part}>
        <ReceiptNotes row={row} canWrite={canDecide} now={now} />
      </div>
    </article>
  );
}
