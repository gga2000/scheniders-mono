"use client";

import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatIQD, formatWhen } from "@/lib/format";
import type { ReceiptRead } from "@/lib/receipt-reads";
import { receiptLineClass } from "@/components/payments/receipt-list-item";

/** One receipt that was added by itself, in the list under the waiting ones: the shop, the amount, when it was added. */
export function SecondLookItem({ read, open, now, onOpen }: { read: ReceiptRead; open: boolean; now: number; onOpen: () => void }) {
  const t = useT();
  const lang = useConsoleLang();
  const name = read.business_name ?? t("Shop", "متجر");
  return (
    <button type="button" onClick={onOpen} aria-current={open} className={receiptLineClass(open)}>
      <span className="name-dir block w-full truncate text-sm font-semibold text-foreground" title={name}>
        {name}
      </span>
      <span className="flex w-full items-center justify-between gap-2 text-foreground">
        <bdi className="text-sm tabular-nums">{formatIQD(read.asked_iqd)}</bdi>
        {read.credited_at && (
          <span className="name-dir text-[13px] text-foreground/70">
            {t("Added", "انضاف")} {formatWhen(read.credited_at, new Date(now), lang)}
          </span>
        )}
      </span>
    </button>
  );
}
