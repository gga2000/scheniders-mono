"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { dayOf } from "@/lib/baghdad-day";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatCount, formatDayTime, formatIQD, formatTime } from "@/lib/format";
import { likelyReceipts, type DayReceipt } from "@/lib/money-close";
import { ToneChip } from "@/components/shared/kit";

/** What one app's figure is made of, to hold against the app's own list. A receipt as large as the difference is marked, before the list is opened too. */
export function CloseReceipts({ receipts, day, gap }: { receipts: DayReceipt[]; day: string; gap: number | null }) {
  const t = useT();
  const lang = useConsoleLang();
  const listId = useId();
  const [open, setOpen] = useState(false);
  if (receipts.length === 0) return null;
  const likely = likelyReceipts(receipts, gap);
  const notCounted: Record<DayReceipt["state"], string | null> = {
    in: null,
    waiting: t("waits to be checked", "ينتظر الفحص"),
    refused: t("refused", "انرفض"),
    taken_back: t("taken back", "انسحبت فلوسه"),
  };
  return (
    <div className="pt-1">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen(!open)}
        className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-[13px] font-semibold text-foreground transition-colors hover:bg-foreground/5"
      >
        <span className="shrink-0">{t("Receipts", "وصولات هذا اليوم")}</span>
        <span className="tabular-nums text-foreground/70">{formatCount(receipts.length)}</span>
        {likely.length > 0 && !open && <ToneChip tone="amber">{t("One is the difference", "بيها بكد الفرق")}</ToneChip>}
        <ChevronDown className={cn("ml-auto h-4 w-4 shrink-0 text-foreground/70 motion-safe:transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      {open && (
        <ul id={listId} className="grid gap-0.5 pt-1">
          {receipts.map((receipt) => {
            const why = notCounted[receipt.state];
            const shop = receipt.shop ?? t("Shop", "متجر");
            const at = dayOf(receipt.sent_at) === day ? formatTime(receipt.sent_at) : formatDayTime(receipt.sent_at, undefined, lang);
            return (
              <li key={receipt.id} className={cn("flex items-start justify-between gap-3 rounded-xl px-3 py-2", likely.includes(receipt) && "bg-amber-500/12")}>
                <div className="min-w-0">
                  <Link href={`/merchants/${receipt.tenant_id}`} title={shop} className="name-dir block truncate text-[14px] font-semibold text-foreground hover:underline">
                    {shop}
                  </Link>
                  <p className="name-dir text-[13px] text-foreground/70">
                    {receipt.online ? t(`Paid by card ${at}`, `دفع بالبطاقة ${at}`) : t(`Sent ${at}`, `انرسل ${at}`)}
                    {why && `${t(",", "،")} ${why}`}
                  </p>
                </div>
                <span className="shrink-0 text-right">
                  <span className={cn("block text-[14px] tabular-nums", why ? "text-foreground/70" : "font-semibold text-foreground")}>{formatIQD(receipt.iqd)}</span>
                  {likely.includes(receipt) && <span className="block text-[13px] font-semibold text-[var(--ink-amber)]">{t("the difference", "بكد الفرق")}</span>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
