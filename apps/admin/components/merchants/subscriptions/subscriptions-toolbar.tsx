"use client";

import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { CheckSquare, Download, Maximize2, Minimize2, RefreshCw, Search, X } from "lucide-react";
import { MerchantsViewSwitch } from "@/components/merchants/merchants-view-switch";
import { ToolbarGroup } from "@/components/shared/toolbar/toolbar-group";
import { ToolbarIconButton } from "@/components/shared/toolbar/toolbar-icon-button";
import { downloadSelectedShops } from "@/lib/download-export";
import { formatCount } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/console-lang";
import { useAdminStore } from "@/store/use-admin-store";
import { PLAN_FILTER_OPTIONS } from "@/types/admin";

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

function SearchBox({ typed, onTyped, className }: { typed: string; onTyped: (value: string) => void; className?: string }) {
  const t = useT();
  return (
    <div className={cn("relative", className)}>
      <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground/40 pointer-events-none" aria-hidden="true" />
      <input
        type="text"
        value={typed}
        onChange={(e) => onTyped(e.target.value)}
        placeholder={t("Search by name, shop number, phone or email...", "ابحث بالاسم، رقم المتجر، الموبايل أو الإيميل…")}
        aria-label={t("Search shops", "ابحث بالمتاجر")}
        className="w-full pl-10 pr-9 py-2.5 text-sm rounded-xl bg-[var(--background)] border border-[var(--card-border)] outline-none focus:border-foreground/30 focus:ring-2 focus:ring-foreground/5 placeholder:text-foreground/40"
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

  if (collapsed) {
    return (
      <div className="flex items-center gap-4 rounded-2xl bg-white/60 backdrop-blur-md border border-[var(--card-border)] shadow-sm px-4 py-2.5">
        <p className="flex items-baseline gap-1.5 shrink-0">
          <span className="text-xl font-bold tabular-nums text-foreground">{total === undefined ? "—" : formatCount(total)}</span>
          <span className="text-sm text-foreground/60">{t("shops", "متجر")}</span>
        </p>
        <SearchBox typed={typed} onTyped={onTyped} className="flex-1 max-w-xl mx-auto" />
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
    <div className="flex items-start gap-3">
      <ToolbarGroup label={t("View", "العرض")}>
        <MerchantsViewSwitch bare />
      </ToolbarGroup>

      <ToolbarGroup label={t("Filter", "الفلتر")} className="flex-1 min-w-0">
        <SearchBox typed={typed} onTyped={onTyped} className="flex-1 min-w-48" />
        <select
          value={plan ?? ""}
          onChange={(e) => onPlan(e.target.value || null)}
          aria-label={t("Plan", "الباقة")}
          className="py-2.5 px-3 text-sm rounded-xl bg-[var(--background)] border border-[var(--card-border)] text-foreground"
        >
          <option value="">{t("All plans", "كل الباقات")}</option>
          {PLAN_FILTER_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </ToolbarGroup>

      <ToolbarGroup label={t("Tools", "أدوات")}>
        <ToolbarIconButton
          icon={RefreshCw}
          label={t("Refresh", "حدّث")}
          onClick={onRefresh}
          aria-busy={isFetching}
          className={cn(isFetching && "[&>svg]:animate-spin")}
        />
        <ToolbarIconButton icon={Minimize2} label={t("Collapse the toolbar", "صغّر الشريط")} onClick={() => fold(true)} />
      </ToolbarGroup>

      <ToolbarGroup label={t("Export", "تصدير")}>
        <ToolbarIconButton icon={Download} label={t("Export these shops", "صدّر هاي المتاجر")} disabled={shownIds.length === 0} onClick={exportShown} />
      </ToolbarGroup>

      <ToolbarGroup label={t("Select", "تحديد")} className="ms-auto">
        <button
          type="button"
          disabled={shownIds.length === 0}
          onClick={() => (allShownSelected ? clearSelection() : selectAll([...shownIds]))}
          className="inline-flex items-center gap-2 rounded-xl bg-[#1c1b19] text-white px-3.5 py-2.5 text-sm font-semibold hover:bg-black disabled:opacity-40 disabled:pointer-events-none dark:bg-primary dark:text-black"
        >
          {allShownSelected ? <X className="w-4 h-4" aria-hidden="true" /> : <CheckSquare className="w-4 h-4" aria-hidden="true" />}
          {allShownSelected ? t("Clear", "شيل التحديد") : t("Select page", "حدّد الصفحة")}
        </button>
      </ToolbarGroup>
    </div>
  );
}
