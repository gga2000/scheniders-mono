"use client";

import { useEffect, useRef } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { notCredited, TRANSFER_NO_TYPED_MAX, transferRepeatLines, type TopupQueueItem } from "@/lib/topup-queue";
import type { TransferNumber } from "@/hooks/use-transfer-number";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { FIELD, QUIET_BUTTON } from "@/components/shared/kit";

const HEADING = "block text-xs font-semibold text-foreground/70";

interface ReceiptTransferNumberProps {
  row: TopupQueueItem;
  transfer: TransferNumber;
  canWrite: boolean;
  now: number;
  /** The number stands in the photo's facts already: only its warnings are left to say. */
  folded: boolean;
  /** Someone just asked to change it. */
  focus: boolean;
  className: string;
}

/**
 * The transfer number staff read off the receipt (money desk q5), typed once.
 * The database cleans it and checks every shop's receipts: a number already
 * on another receipt gets a warning line, a stronger one when that receipt is
 * another shop's.
 */
export function ReceiptTransferNumber({ row, transfer, canWrite, now, folded, focus, className }: ReceiptTransferNumberProps) {
  const t = useT();
  const lang = useConsoleLang();
  const { number, unsaved, saving, error } = transfer;
  const box = useRef<HTMLInputElement>(null);
  // The press that failed may have been on Add, further down: back to what has to change.
  useEffect(() => {
    if (error) box.current?.focus();
  }, [error]);
  const repeats = transferRepeatLines(canWrite ? notCredited(row.transfer_no_repeats) : row.transfer_no_repeats, new Date(now), lang);
  const inputId = `transfer-${row.id}`;
  if (folded && repeats.length === 0) return null;

  return (
    <section className={cn("space-y-2", className)} aria-label={t("Transfer number", "رقم التحويل")} data-testid="receipt-transfer-no">
      {folded ? null : canWrite ? (
        <label htmlFor={inputId} className={HEADING}>
          {t("Transfer no.", "رقم التحويل")}
        </label>
      ) : (
        <h3 className={HEADING}>{t("Transfer no.", "رقم التحويل")}</h3>
      )}
      {folded ? null : canWrite ? (
        <div className="flex items-center gap-1.5">
          <input
            ref={box}
            id={inputId}
            autoFocus={focus}
            value={number}
            onChange={(e) => transfer.type(e.target.value)}
            maxLength={TRANSFER_NO_TYPED_MAX}
            autoComplete="off"
            spellCheck={false}
            placeholder={t("From the receipt", "من الوصل")}
            aria-invalid={error !== null}
            aria-describedby={error ? `${inputId}-error` : undefined}
            className={cn(FIELD, "h-10 min-w-0 flex-1 px-3 text-sm font-semibold tabular-nums placeholder:font-normal", error && "border-[var(--ink-red)] focus:border-[var(--ink-red)]")}
          />
          {/* The quiet one: Add saves a typed number too. */}
          <button type="button" onClick={() => transfer.save()} disabled={!unsaved || saving} aria-busy={saving} className={cn(QUIET_BUTTON, "shrink-0")}>
            {saving && <Loader2 className="h-4 w-4 motion-safe:animate-spin" />}
            {t("Save", "احفظ")}
          </button>
        </div>
      ) : (
        <p className="text-sm font-semibold tabular-nums text-foreground">
          {row.transfer_no ?? t("None yet", "ماكو بعد")}
        </p>
      )}
      {error && (
        <p id={`${inputId}-error`} role="alert" className="text-xs text-[var(--ink-red)]">
          {error}
        </p>
      )}
      {repeats.map((line) => (
        <p
          key={line.text}
          className={cn(
            "flex items-start gap-1 text-xs text-[var(--ink-red)]",
            line.otherShop ? "rounded-lg bg-red-500/10 px-2 py-1 font-semibold" : "font-medium",
          )}
          data-testid="transfer-repeat"
        >
          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
          <span className="name-dir">
            {line.intro}
            <bdi>{line.shop}</bdi>
            {line.shopNo}
            {line.after}
          </span>
        </p>
      ))}
    </section>
  );
}
