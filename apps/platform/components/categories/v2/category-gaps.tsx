"use client";

import { AlertCircle, CheckCircle2, EyeOff, FolderOpen, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { NO_CATEGORY } from "@/components/products/advanced-filters";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { productFilterHref } from "@/lib/product-filter-param";
import { cn, formatCount } from "@/lib/utils";
import { useCategoryStore, type CategoryGap } from "@/store/use-category-store";

interface CategoryGapsProps {
  /** Products for sale that sit in no category. */
  uncategorized: number;
  /** Categories left out of the store's menu. */
  hidden: number;
  /** Categories with no product in them. */
  empty: number;
}

const PILL = "inline-flex h-10 items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition-colors";
const QUIET = "border-[var(--card-border)] bg-[var(--card-bg)] text-foreground hover:bg-[var(--background)]";

/**
 * What the categories need, in one line: products with no category, hidden
 * categories, empty ones. A tap shows them; when there is nothing the line
 * says so.
 */
export function CategoryGaps({ uncategorized, hidden, empty }: CategoryGapsProps) {
  const { t } = useLanguage();
  const textDir = useTextDir();
  const gap = useCategoryStore((s) => s.filters.gap);
  const showGap = useCategoryStore((s) => s.showGap);

  if (uncategorized + hidden + empty === 0) {
    return (
      <p dir={textDir} className="flex items-center gap-2 text-left text-sm text-muted" data-testid="category-gaps-clear">
        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-300" aria-hidden />
        {t("categories.gaps.none")}
      </p>
    );
  }

  const filters: { id: Exclude<CategoryGap, "all">; count: number; icon: LucideIcon; label: string }[] = [
    { id: "hidden", count: hidden, icon: EyeOff, label: "categories.gaps.hidden" },
    { id: "empty", count: empty, icon: FolderOpen, label: "categories.gaps.empty" },
  ];
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="category-gaps">
      {uncategorized > 0 && (
        <Link
          href={productFilterHref({ categoryId: NO_CATEGORY })}
          className={cn(PILL, "border-amber-500/30 bg-amber-500/10 text-amber-800 hover:bg-amber-500/20 dark:text-amber-300")}
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />
          <bdi>{t("categories.gaps.uncategorized", { count: uncategorized })}</bdi>
        </Link>
      )}
      {filters
        .filter((f) => f.count > 0)
        .map(({ id, count, icon: Icon, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={gap === id}
            onClick={() => showGap(gap === id ? "all" : id)}
            className={cn(PILL, gap === id ? "border-transparent bg-[var(--ink)] text-white" : QUIET)}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden />
            <bdi>{t(label, { n: formatCount(count) })}</bdi>
          </button>
        ))}
    </div>
  );
}
