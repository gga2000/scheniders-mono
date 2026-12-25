"use client";

import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { CheckSquare, CreditCard, Download, Maximize2, Minimize2, RefreshCw, X } from "lucide-react";
import { SubscriptionsSearch } from "@/components/merchants/subscriptions/subscriptions-search";
import { MerchantsViewSwitch } from "@/components/merchants/merchants-view-switch";
import { FilterDropdown, planOptions } from "@/components/merchants/merchant-filter-bar-v2";
import { ToolbarGroup } from "@/components/shared/toolbar/toolbar-group";
import { ToolbarIconButton } from "@/components/shared/toolbar/toolbar-icon-button";
import { downloadSelectedShops } from "@/lib/download-export";
import { formatCount } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/console-lang";
import { useAdminStore } from "@/store/use-admin-store";

/** Where the bar remembers that staff folded it away. */
export const TOOLBAR_COLLAPSED_KEY = "adminSubscriptionsToolbarCollapsed";

// The folded flag lives in localStorage; this tab hears its own writes, other tabs through "storage".
const collapsedListeners = new Set<() => void>();
function subscribeCollapsed(listener: () => void) {
  collapsedListeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    collapsedListeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}
const readCollapsed = () => window.localStorage.getItem(TOOLBAR_COLLAPSED_KEY) === "true";
// The server render has no storage: it draws the open bar, as the first visit does.
const readCollapsedOnServer = () => false;
function writeCollapsed(next: boolean) {
  window.localStorage.setItem(TOOLBAR_COLLAPSED_KEY, String(next));
  collapsedListeners.forEach((listener) => listener());
}

/**
 * The Subscriptions view's toolbar, grouped like the merchant app's Orders page:
 * VIEW (views; Subscriptions has a Cards and a Sheet button there), FILTER (search, plan), TOOLS (refresh, collapse),
 * EXPORT (the shops on screen) and SELECT (tick the shops on screen).
 * Folded, it is one slim line: the shop count, the search and Expand.
 */
export function SubscriptionsToolbar({
  typed,
  onTyped,
  plan,
  onPlan,
  shownIds,
  total,
  isFetching,
  onRefresh,
  onThin,
}: {
  typed: string;
  onTyped: (value: string) => void;
  plan: string | null;
  onPlan: (plan: string | null) => void;
  /** The ids of the shops on screen now. */
  shownIds: readonly string[];
  /** Shops in the current list across every page; undefined until read. */
  total: number | undefined;
  isFetching: boolean;
  onRefresh: () => void;
  /** Brought back over the scrolled list: drawn whole, and folding it only brings the thin bar back. */
  onThin?: () => void;
}) {
  const t = useT();
  const selected = useAdminStore((s) => s.selectedMerchants);
  const selectAll = useAdminStore((s) => s.selectAllMerchants);
  const clearSelection = useAdminStore((s) => s.clearSelection);

  const collapsed = useSyncExternalStore(subscribeCollapsed, readCollapsed, readCollapsedOnServer);
  const fold = writeCollapsed;

  const allShownSelected = shownIds.length > 0 && shownIds.every((id) => selected.has(id));

  function exportShown() {
    downloadSelectedShops(shownIds).catch(() => toast.error(t("The export failed. Try again.", "ما كدرنا نصدّر. جرّب مرة ثانية.")));
  }

  if (collapsed && !onThin) {
    return (
      <div className="flex items-center gap-4 rounded-2xl bg-[var(--card-bg)] border border-[var(--card-border)] shadow-sm px-4 py-2.5">
        <p className="flex items-baseline gap-1.5 shrink-0">
          <span className="text-xl font-bold tabular-nums text-foreground">{total === undefined ? "—" : formatCount(total)}</span>
          <span className="text-sm text-foreground/60">{t("shops", "متجر")}</span>
        </p>
        <SubscriptionsSearch
          typed={typed}
          onTyped={onTyped}
          hint={t("Search by name, shop number, phone or email...", "ابحث بالاسم، رقم المتجر، الموبايل أو الإيميل…")}
          className="flex-1 max-w-xl mx-auto"
        />
        <button
          type="button"
          onClick={() => fold(false)}
          className="inline-flex items-center gap-2 rounded-xl border border-[var(--card-border)] px-3.5 py-2 text-sm font-semibold text-foreground hover:bg-foreground/5"
        >
          <Maximize2 className="w-4 h-4" aria-hidden="true" />
          {t("Expand", "كبّر")}
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-start gap-3">
      <ToolbarGroup label={t("View", "العرض")}>
        <MerchantsViewSwitch bare />
      </ToolbarGroup>

      <ToolbarGroup label={t("Filter", "الفلتر")} className="flex-1 min-w-[24rem]">
        <SubscriptionsSearch typed={typed} onTyped={onTyped} hint={t("Name, number, phone", "اسم، رقم، موبايل")} className="flex-1 min-w-0" />
        <FilterDropdown icon={CreditCard} label={t("Plan", "الباقة")} value={plan} options={planOptions(t)} onChange={onPlan} className="h-9 shrink-0" />
      </ToolbarGroup>

      <ToolbarGroup label={t("Tools", "أدوات")}>
        <ToolbarIconButton
          icon={RefreshCw}
          label={t("Refresh", "حدّث")}
          onClick={onRefresh}
          aria-busy={isFetching}
          className={cn(isFetching && "[&>svg]:animate-spin")}
        />
        <ToolbarIconButton
          icon={Minimize2}
          label={onThin ? t("Back to the thin bar", "رجّع الشريط الخفيف") : t("Collapse the toolbar", "صغّر الشريط")}
          onClick={onThin ?? (() => fold(true))}
        />
      </ToolbarGroup>

      <ToolbarGroup label={t("Export", "تصدير")}>
        <ToolbarIconButton icon={Download} label={t("Export these shops", "صدّر هاي المتاجر")} disabled={shownIds.length === 0} onClick={exportShown} />
      </ToolbarGroup>

      <ToolbarGroup label={t("Select", "تحديد")} className="ms-auto">
        <button
          type="button"
          disabled={shownIds.length === 0}
          onClick={() => (allShownSelected ? clearSelection() : selectAll([...shownIds]))}
          className="inline-flex items-center gap-2 rounded-xl bg-[#1c1b19] text-white h-9 px-3.5 text-sm font-semibold hover:bg-black disabled:opacity-40 disabled:pointer-events-none dark:bg-primary dark:text-black"
        >
          {allShownSelected ? <X className="w-4 h-4" aria-hidden="true" /> : <CheckSquare className="w-4 h-4" aria-hidden="true" />}
          {allShownSelected ? t("Clear", "شيل التحديد") : t("Select page", "حدّد الصفحة")}
        </button>
      </ToolbarGroup>
    </div>
  );
}
