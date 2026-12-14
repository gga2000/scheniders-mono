"use client";

import { useState } from "react";
import { ArrowUpDown, Check } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@scheniders/ui";
import { useAdminStore } from "@/store/use-admin-store";
import { ToolbarIconButton } from "@/components/shared/toolbar/toolbar-icon-button";
import { cn } from "@/lib/utils";
import type { MerchantSortColumn } from "@/lib/merchant-sort";
import type { SortConfig } from "@/types/admin";

type Direction = SortConfig["direction"];

/** The orders the menu offers: columns of lib/merchant-sort.ts staff sort by, each with words for both ways. */
export const MERCHANT_SORT_OPTIONS: ReadonlyArray<{
  column: MerchantSortColumn;
  label: string;
  /** Listed first: the way staff most often want it. */
  ways: ReadonlyArray<{ direction: Direction; label: string }>;
}> = [
  { column: "business", label: "Business name", ways: [{ direction: "asc", label: "A to Z" }, { direction: "desc", label: "Z to A" }] },
  { column: "created", label: "Date joined", ways: [{ direction: "desc", label: "Newest first" }, { direction: "asc", label: "Oldest first" }] },
  { column: "balance", label: "Wallet balance", ways: [{ direction: "desc", label: "Highest first" }, { direction: "asc", label: "Lowest first" }] },
  { column: "health", label: "Health", ways: [{ direction: "asc", label: "Weakest first" }, { direction: "desc", label: "Strongest first" }] },
  { column: "plan", label: "Plan", ways: [{ direction: "asc", label: "A to Z" }, { direction: "desc", label: "Z to A" }] },
  { column: "status", label: "Status", ways: [{ direction: "asc", label: "A to Z" }, { direction: "desc", label: "Z to A" }] },
];

/** "Wallet balance, highest first" for the sort the list has, or null when it has the default order. */
export function sortDescription(sortConfig: readonly SortConfig[]): string | null {
  const first = sortConfig[0];
  if (!first) return null;
  const option = MERCHANT_SORT_OPTIONS.find((o) => o.column === first.column);
  const way = option?.ways.find((w) => w.direction === first.direction);
  const text = option && way ? `${option.label}, ${way.label.toLowerCase()}` : `${first.column}, ${first.direction === "asc" ? "ascending" : "descending"}`;
  return sortConfig.length > 1 ? `${text} +${sortConfig.length - 1}` : text;
}

/**
 * The FILTER group's sort: one column and a direction for the whole list (the table's and
 * sheet's headers share the same order). Raised while the list is not in its default order.
 */
export function MerchantSortMenu() {
  const [open, setOpen] = useState(false);
  const sortConfig = useAdminStore((s) => s.sortConfig);
  const setSort = useAdminStore((s) => s.setSort);
  const clearSort = useAdminStore((s) => s.clearSort);

  const described = sortDescription(sortConfig);
  const only = sortConfig.length === 1 ? sortConfig[0] : undefined;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <ToolbarIconButton
          icon={ArrowUpDown}
          label={described ? `Sort · ${described}` : "Sort"}
          tone={described || open ? "on" : "plain"}
        />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-72 p-1 bg-[var(--card-bg)] border border-[var(--card-border)] rounded-xl shadow-xl"
      >
        <button
          type="button"
          onClick={() => {
            clearSort();
            setOpen(false);
          }}
          className={cn(
            "w-full flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-md transition-colors text-left",
            described ? "text-foreground/80 hover:bg-foreground/[0.04]" : "bg-foreground/[0.06] font-semibold text-foreground",
          )}
        >
          <span className="flex-1">Default order</span>
          <span className="text-foreground/70 font-normal">Newest first</span>
          {!described && <Check className="w-3.5 h-3.5" aria-hidden />}
        </button>
        <div aria-hidden className="my-1 h-px bg-foreground/10" />
        <ul>
          {MERCHANT_SORT_OPTIONS.map((option) => (
            <li key={option.column} className="flex items-center gap-1 px-2.5 py-1">
              <span className="flex-1 text-xs text-foreground/80">{option.label}</span>
              {option.ways.map((way) => {
                const on = only?.column === option.column && only.direction === way.direction;
                return (
                  <button
                    key={way.direction}
                    type="button"
                    aria-pressed={on}
                    aria-label={`${option.label}, ${way.label.toLowerCase()}`}
                    onClick={() => {
                      setSort(option.column, way.direction);
                      setOpen(false);
                    }}
                    className={cn(
                      "px-2 py-1 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap",
                      on
                        ? "bg-[#1E1E1E] text-white border-[#1E1E1E] dark:bg-white dark:text-[#1E1E1E] dark:border-white"
                        : "border-[var(--card-border)] text-foreground/70 hover:text-foreground hover:border-foreground/30",
                    )}
                  >
                    {way.label}
                  </button>
                );
              })}
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
