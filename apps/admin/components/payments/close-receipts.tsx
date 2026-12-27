"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { dayOf } from "@/lib/baghdad-day";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatCount, formatDayTime, formatIQD, formatTime } from "@/lib/format";
import type { DayReceipt } from "@/lib/money-close";
import { ToneChip } from "@/components/shared/kit";
import { OpenReceipt } from "./open-receipt";

/** What one app's figure is made of, to hold against the app's own list. The ones as large as the difference (`likely`) are marked, before the list is opened too. */
export function CloseReceipts({ receipts, likely, day }: { receipts: DayReceipt[]; likely: DayReceipt[]; day: string }) {
  const t = useT();
  const lang = useConsoleLang();
  const listId = useId();
  const [open, setOpen] = useState(false);
  if (receipts.length === 0) return null;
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
        className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-xs font-semibold text-foreground transition-colors hover:bg-foreground/5"
      >
        <span className="shrink-0">{t("Receipts", "وصولات هذا اليوم")}</span>
        <span className="tabular-nums text-foreground/70">{formatCount(receipts.length)}</span>
        {likely.length > 0 && !open && <ToneChip tone="amber">{t("Same as the difference", "بيها بكد الفرق")}</ToneChip>}
        <ChevronDown className={cn("ml-auto h-4 w-4 shrink-0 text-foreground/70 motion-safe:transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      {open && (
        <ul id={listId} className="grid gap-0.5 pt-1">
          {receipts.map((receipt) => {
            const why = notCounted[receipt.state];
            const shop = receipt.shop ?? t("Shop", "متجر");
            const at = dayOf(receipt.sent_at) === day ? formatTime(receipt.sent_at) : formatDayTime(receipt.sent_at, undefined, lang);
            return (
              <li key={receipt.id} className={cn("flex items-center gap-2 rounded-xl py-1.5 pl-3 pr-1", likely.includes(receipt) && "bg-amber-500/12")}>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <Link href={`/merchants/${receipt.tenant_id}`} title={shop} className="name-dir block min-w-0 truncate text-[14px] font-semibold text-foreground hover:underline">
                      {shop}
                    </Link>
                    <span className={cn("shrink-0 text-[14px] tabular-nums", why ? "text-foreground/70" : "font-semibold text-foreground")}>{formatIQD(receipt.iqd)}</span>
                  </div>
                  {/* Beside each other where both fit; else the mark goes under, still at the amount's side. */}
                  <div className="flex flex-wrap gap-x-3 text-[13px]">
                    <span className="name-dir text-foreground/70">
                      {receipt.online ? t(`Paid by card ${at}`, `دفع بالبطاقة ${at}`) : t(`Sent ${at}`, `انرسل ${at}`)}
                      {why && `${t(",", "،")} ${why}`}
                    </span>
                    {likely.includes(receipt) && <span className="name-dir ml-auto font-semibold text-[var(--ink-amber)]">{t("same as the difference", "بكد الفرق")}</span>}
                  </div>
                </div>
                {/* A card payment has no receipt; its amount stands under the others all the same. */}
                {receipt.receipt_url ? <OpenReceipt receipt={receipt} /> : <span className="w-9 shrink-0" aria-hidden />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
