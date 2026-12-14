"use client";

import { Building2, CheckSquare, Maximize2 } from "lucide-react";
import { useAdminStore } from "@/store/use-admin-store";
import { ExportButton } from "@/components/shared/export-button";
import { MerchantSearchField } from "@/components/merchants/merchant-search-field";
import { SavedViewsMenu } from "@/components/merchants/saved-views-menu";
import { statusFilterLabel } from "@/components/merchants/merchant-filter-bar-v2";
import { cn } from "@/lib/utils";
import { useConsoleLang, useT } from "@/lib/console-lang";

/**
 * The slim sticky bar shown in place of the Merchants toolbar groups and pills when the toolbar
 * is collapsed (like the Orders page's): select box, count, what is picked, search, saved views,
 * export, and Expand.
 */
export function MerchantsCollapsedBar({
  count,
  allSelected,
  canSelect,
  onSelectAll,
}: {
  /** null until the list's first read lands. */
  count: number | null;
  allSelected: boolean;
  canSelect: boolean;
  onSelectAll: () => void;
}) {
  const t = useT();
  const lang = useConsoleLang();
  const selectedCount = useAdminStore((s) => s.selectedMerchants.size);
  const status = statusFilterLabel(useAdminStore((s) => s.statusFilter), lang);
  const setToolbarCollapsed = useAdminStore((s) => s.setToolbarCollapsed);

  return (
    <div
      data-merchants-collapsed-bar
      className="sticky top-2 z-20 flex items-center justify-between gap-3 px-5 py-3 rounded-2xl bg-[var(--card-bg)] border border-[var(--card-border)] shadow-lg merchants-toolbar-group"
    >
      <div className="flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onSelectAll}
          disabled={!canSelect}
          aria-pressed={allSelected}
          aria-label={allSelected ? t("Clear selection", "شيل التحديد") : t("Select page", "حدّد الصفحة")}
          title={allSelected ? t("Clear selection", "شيل التحديد") : t("Select page", "حدّد الصفحة")}
          className={cn(
            "w-5 h-5 rounded border-2 flex items-center justify-center transition-all disabled:opacity-40",
            allSelected
              ? "bg-[#1E1E1E] border-[#1E1E1E] text-white dark:bg-white dark:border-white dark:text-[#1E1E1E]"
              : "border-[var(--card-border)] hover:border-foreground/40",
          )}
        >
          {allSelected && <CheckSquare className="w-3 h-3" />}
        </button>
        <div className="flex items-center gap-2">
          <Building2 className="w-5 h-5 text-foreground" aria-hidden />
          <span className="font-bold text-lg text-foreground tabular-nums">{count ?? "—"}</span>
          <span className="text-sm text-foreground/70">{count === 1 ? t("Merchant", "متجر") : t("Merchants", count !== null && count >= 3 && count <= 10 ? "متاجر" : "متجر")}</span>
        </div>
        {selectedCount > 0 && (
          <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-200">
            {t(`${selectedCount} selected`, `${selectedCount} محدد`)}
          </span>
        )}
        {status && (
          <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200">
            {status}
          </span>
        )}
      </div>

      <MerchantSearchField size="compact" placeholder={t("Search shops", "ابحث بالمتاجر")} className="flex-1 max-w-md" />

      <div className="flex items-center gap-1.5 shrink-0">
        <SavedViewsMenu />
        <ExportButton type="merchants" iconOnly />
        <button
          type="button"
          onClick={() => setToolbarCollapsed(false)}
          className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--background)] border border-[var(--card-border)] text-foreground/70 hover:text-foreground hover:bg-[var(--card-bg)] transition-all text-sm font-semibold"
        >
          <Maximize2 className="w-4 h-4" aria-hidden />
          {t("Expand", "كبّر")}
        </button>
      </div>
    </div>
  );
}
