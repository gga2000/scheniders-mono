"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, CalendarPlus, ChevronUp, FileSpreadsheet, MoreHorizontal, PhoneCall, StickyNote, Trash2 } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@scheniders/ui";
import { moreActionLabel, type MoreAction } from "@/lib/shop-actions";
import { cn } from "@/lib/utils";
import { useConsoleLang, useT } from "@/lib/console-lang";
import type { Pager } from "./shop-window-header";
import { CLOSE_FORM_FIRST, SW_BTN } from "./ui";

const ITEM = "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[13px] font-medium text-foreground hover:bg-foreground/[0.05]";

interface ShopWindowFooterProps {
  shopId: string;
  more: readonly MoreAction[];
  canGiveDays: boolean;
  canAddNote: boolean;
  canImportProducts: boolean;
  /** Staff who handle support log calls (package 3, idea 9). */
  canLogCall: boolean;
  callOpen: boolean;
  onLogCall: () => void;
  waiting: boolean;
  onPick: (action: MoreAction) => void;
  onGiveDays: () => void;
  onAddNote: () => void;
  pager: Pager | null;
  /** A form is open or a write runs: Next waits, so no form lands on the next shop. */
  pagerWaits: boolean;
  onGo: (shopId: string) => void;
}

/**
 * The window's bottom row. Left: the rarer steps under More (delete last, red,
 * set apart), a note, free days. Right: the next shop of the list, because the
 * step that matters for this shop is in the band on top.
 */
export function ShopWindowFooter({
  shopId,
  more,
  canGiveDays,
  canAddNote,
  canImportProducts,
  canLogCall,
  callOpen,
  onLogCall,
  waiting,
  onPick,
  onGiveDays,
  onAddNote,
  pager,
  pagerWaits,
  onGo,
}: ShopWindowFooterProps) {
  const [menu, setMenu] = useState(false);
  const t = useT();
  const lang = useConsoleLang();
  const label = (action: MoreAction) => moreActionLabel(action, lang);
  // "Add a note" has its own button beside More.
  const listed = more.filter((action) => action !== "note");
  const pick = (action: MoreAction) => {
    setMenu(false);
    onPick(action);
  };
  return (
    <footer className="flex items-center gap-2 border-t border-[var(--card-border)] bg-[var(--card-bg)] px-6 py-3.5">
      <Popover open={menu} onOpenChange={(next) => !waiting && setMenu(next)}>
        <PopoverTrigger asChild>
          <button type="button" disabled={waiting} className={cn(SW_BTN, "h-[42px] px-3.5")}>
            <MoreHorizontal className="h-4 w-4" aria-hidden />
            {t("More", "المزيد")}
            <ChevronUp className="h-4 w-4" aria-hidden />
          </button>
        </PopoverTrigger>
        <PopoverContent lang={lang} align="start" side="top" className="w-72 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-1.5 shadow-xl">
          <ul>
            {listed
              .filter((action) => action !== "delete")
              .map((action) => (
                <li key={action}>
                  <button type="button" onClick={() => pick(action)} className={ITEM}>
                    {label(action)}
                  </button>
                </li>
              ))}
            {canImportProducts && (
              <li>
                <Link href={`/merchants/${shopId}/import`} className={ITEM}>
                  <FileSpreadsheet className="h-4 w-4 text-foreground/70" aria-hidden />
                  {t("Import products", "استورد منتجات")}
                </Link>
              </li>
            )}
            <li>
              <Link href={`/merchants/${shopId}`} className={ITEM}>
                <ArrowUpRight className="h-4 w-4 text-foreground/70" aria-hidden />
                {t("Open the shop page", "افتح صفحة المتجر")}
              </Link>
            </li>
            {listed.includes("delete") && (
              // Last, set apart and red: it cannot be undone.
              <li className="mt-1.5 border-t border-[var(--card-border)] pt-1.5">
                <button
                  type="button"
                  onClick={() => pick("delete")}
                  className="flex w-full items-center gap-2 rounded-lg bg-rose-50 px-3 py-2 text-left text-[13px] font-semibold text-rose-800 hover:bg-rose-100 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/20"
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                  {label("delete")}
                </button>
              </li>
            )}
          </ul>
        </PopoverContent>
      </Popover>
      {canLogCall && (
        <button
          type="button"
          onClick={onLogCall}
          disabled={waiting}
          aria-pressed={callOpen}
          className={cn(SW_BTN, "h-[42px] px-3.5", callOpen && "border-foreground ring-1 ring-foreground")}
          data-testid="shop-window-log-call"
        >
          <PhoneCall className="h-4 w-4" aria-hidden />
          {t("Log a call", "سجّل اتصال")}
        </button>
      )}
      {canAddNote && (
        <button type="button" onClick={onAddNote} disabled={waiting} className={cn(SW_BTN, "h-[42px] px-3.5")}>
          <StickyNote className="h-4 w-4" aria-hidden />
          {t("Add a note", "ضيف ملاحظة")}
        </button>
      )}
      {canGiveDays && (
        <button type="button" onClick={onGiveDays} disabled={waiting} className={cn(SW_BTN, "h-[42px] px-3.5")}>
          <CalendarPlus className="h-4 w-4" aria-hidden />
          {t("Give free days", "انطي أيام مجانية")}
        </button>
      )}

      {pager && pager.next && (
        <div className="ml-auto flex items-center gap-3">
          <span className="text-[13px] text-foreground/70 tabular-nums">
            {t("Next in the list:", "الجاي بالقائمة:")}{" "}
            <span className="font-semibold text-foreground">
              {pager.at + 2} {t("of", "من")} {pager.of}
            </span>
          </span>
          <button
            type="button"
            disabled={pagerWaits}
            title={pagerWaits ? CLOSE_FORM_FIRST[lang] : undefined}
            onClick={() => pager.next && onGo(pager.next)}
            className={cn(SW_BTN, "h-[42px] px-4 text-[14px]")}
          >
            {t("Next shop", "المتجر اللي بعده")}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </button>
        </div>
      )}
    </footer>
  );
}
