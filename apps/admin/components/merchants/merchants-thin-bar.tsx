"use client";

import type { ReactNode } from "react";
import { Maximize2, SlidersHorizontal, Store, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@scheniders/ui";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { SHOPS_AR, countAr, formatCount } from "@/lib/format";

const BUTTON =
  "inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3.5 text-sm font-semibold text-white bg-white/10 transition-colors hover:bg-white/20 outline-none focus-visible:ring-2 focus-visible:ring-white/60";

/**
 * The one dark line over the Merchants list while it scrolls: how many shops,
 * the search, the filters with how many are on, what is ticked, and the way
 * back to the full toolbar.
 */
export function MerchantsThinBar({
  count,
  search,
  filters,
  filtersOn,
  selectedCount,
  onClearSelection,
  onFull,
}: {
  /** Shops in the list, every page of it; undefined until read. */
  count: number | undefined;
  /** The page's own search box, with the same words in it. */
  search: ReactNode;
  /** The page's own filters, drawn in a panel under the button. */
  filters: ReactNode;
  filtersOn: number;
  selectedCount: number;
  onClearSelection: () => void;
  onFull: () => void;
}) {
  const t = useT();
  const lang = useConsoleLang();
  return (
    <div
      data-merchants-thin-bar
      className="flex h-14 items-center gap-3 rounded-2xl bg-[#1c1b19] px-4 text-white shadow-xl shadow-black/20 dark:ring-1 dark:ring-white/15"
    >
      <p className="flex shrink-0 items-center gap-2 text-sm font-semibold tabular-nums">
        <Store className="h-4 w-4 text-white/60" aria-hidden />
        <span className="name-dir">
          {count === undefined ? "—" : lang === "ar" ? countAr(count, SHOPS_AR) : `${formatCount(count)} ${count === 1 ? "shop" : "shops"}`}
        </span>
      </p>

      <div className="min-w-0 max-w-md flex-1 text-foreground">{search}</div>

      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            className={BUTTON}
            aria-label={filtersOn > 0 ? t(`Filters, ${filtersOn} on`, `الفلاتر، ${filtersOn} شغّالة`) : undefined}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden />
            {t("Filters", "الفلاتر")}
            {filtersOn > 0 && (
              <span className="min-w-5 rounded-full bg-white px-1.5 text-center text-[13px] font-bold leading-5 tabular-nums text-[#1c1b19]">
                {filtersOn}
              </span>
            )}
          </button>
        </PopoverTrigger>
        <PopoverContent
          lang={lang}
          align="start"
          sideOffset={12}
          collisionPadding={24}
          className="w-[min(46rem,calc(100vw-3rem))] rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 shadow-xl"
        >
          {filters}
        </PopoverContent>
      </Popover>

      <div className="ml-auto flex shrink-0 items-center gap-3">
        {selectedCount > 0 && (
          <span className="flex h-9 items-center gap-1.5 rounded-xl bg-violet-500 pl-3 pr-1.5 text-sm font-semibold tabular-nums">
            <span className="name-dir">{t(`${selectedCount} selected`, `${selectedCount} محدد`)}</span>
            <button
              type="button"
              onClick={onClearSelection}
              aria-label={t("Clear selection", "شيل التحديد")}
              title={t("Clear selection", "شيل التحديد")}
              className="rounded-lg p-1 hover:bg-white/20"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </span>
        )}
        <button type="button" onClick={onFull} className={BUTTON}>
          <Maximize2 className="h-4 w-4" aria-hidden />
          {t("Full toolbar", "الشريط الكامل")}
        </button>
      </div>
    </div>
  );
}
