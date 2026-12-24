"use client";

import { Search, X } from "lucide-react";
import { useAdminStore } from "@/store/use-admin-store";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/console-lang";

/**
 * The Merchants search box, bound to the store's one search. The toolbar's FILTER group,
 * the collapsed bar and the plain filter bar all draw this, so they always show the same words.
 */
export function MerchantSearchField({
  placeholder,
  size = "large",
  className,
}: {
  placeholder?: string;
  /** large: the filter bar's own row; compact: toolbar height. */
  size?: "large" | "compact";
  className?: string;
}) {
  const t = useT();
  const searchQuery = useAdminStore((s) => s.searchQuery);
  const setSearchQuery = useAdminStore((s) => s.setSearchQuery);

  return (
    <div className={cn("relative", className)}>
      <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground/40 pointer-events-none" />
      <input
        type="text"
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        placeholder={placeholder ?? t("Search by name, email, slug, or ID...", "ابحث بالاسم، الإيميل، الـslug، أو الـID...")}
        aria-label={t("Search merchants", "ابحث بالتجار")}
        className={cn(
          "w-full pl-10 text-sm bg-[var(--background)] border border-[var(--card-border)] outline-none focus:border-foreground/30 focus:ring-2 focus:ring-foreground/5 transition-all placeholder:text-foreground/40",
          searchQuery ? "pr-9" : "pr-2",
          size === "large" ? "py-3 rounded-2xl" : "py-2 rounded-xl",
        )}
      />
      {searchQuery && (
        <button
          type="button"
          onClick={() => setSearchQuery("")}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md hover:bg-foreground/[0.05] text-foreground/70 hover:text-foreground transition-colors"
          aria-label={t("Clear search", "امسح البحث")}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
