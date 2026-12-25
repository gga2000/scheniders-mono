"use client";

import { Search, X } from "lucide-react";
import { useT } from "@/lib/console-lang";
import { cn } from "@/lib/utils";

/** The Subscriptions search box: the full toolbar, the folded one and the thin bar draw this over the same words. */
export function SubscriptionsSearch({
  typed,
  onTyped,
  hint,
  className,
}: {
  typed: string;
  onTyped: (value: string) => void;
  hint: string;
  className?: string;
}) {
  const t = useT();
  return (
    <div className={cn("relative", className)}>
      <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground/40 pointer-events-none" aria-hidden="true" />
      <input
        type="text"
        value={typed}
        onChange={(e) => onTyped(e.target.value)}
        placeholder={hint}
        aria-label={t("Search shops", "ابحث بالمتاجر")}
        className={cn(
          "w-full h-9 pl-10 text-sm rounded-xl bg-[var(--background)] border border-[var(--card-border)] outline-none focus:border-foreground/30 focus:ring-2 focus:ring-foreground/5 placeholder:text-foreground/40",
          typed ? "pr-9" : "pr-2",
        )}
      />
      {typed && (
        <button
          type="button"
          onClick={() => onTyped("")}
          aria-label={t("Clear search", "امسح البحث")}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-foreground/50 hover:text-foreground"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
