"use client";

import { memo, useState, useRef, useEffect } from "react";
import { Eye } from "lucide-react";
import { cn } from "@/lib/utils";
import { ToolbarIconButton } from "@/components/shared/toolbar/toolbar-icon-button";
import { MERCHANT_COLUMNS } from "@/types/admin";
import { useConsoleLang, useT } from "@/lib/console-lang";

/** The Arabic twin of each MERCHANT_COLUMNS label, by column id. */
export const MERCHANT_COLUMN_LABEL_AR: Record<string, string> = {
  business: "المتجر",
  plan: "الباقة",
  status: "الحالة",
  city: "المدينة",
  balance: "الرصيد",
  orders: "الطلبات، 30 يوم",
  health: "الصحة",
  revenue: "رسومنا، 30 يوم",
  lastActive: "آخر نشاط",
  tags: "الوسوم",
  sparkline: "الاتجاه",
  actions: "إجراءات",
};

interface ColumnVisibilityProps {
  hiddenColumns: string[];
  onToggle: (col: string) => void;
  onReset: () => void;
  /** A toolbar icon (raised while columns are hidden), for a toolbar group. */
  bare?: boolean;
}

export const MerchantColumnVisibility = memo(function MerchantColumnVisibility({
  hiddenColumns,
  onToggle,
  onReset,
  bare = false,
}: ColumnVisibilityProps) {
  const lang = useConsoleLang();
  const t = useT();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const hiddenSet = new Set(hiddenColumns);

  return (
    <div ref={ref} className="relative">
      {bare ? (
        <ToolbarIconButton
          icon={Eye}
          label={t("Toggle column visibility", "شغّل وطفّي الأعمدة")}
          tone={hiddenColumns.length > 0 ? "on" : "plain"}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        />
      ) : (
      <button
        onClick={() => setOpen(!open)}
        className={cn(
          "p-1.5 rounded-xl transition-all text-xs border border-[var(--card-border)] bg-[var(--card-bg)]",
          hiddenColumns.length > 0
            ? "text-[var(--primary)] ring-1 ring-[var(--primary)]/20"
            : "text-foreground/70 hover:text-foreground/70"
        )}
        title={t("Toggle columns", "شغّل وطفّي الأعمدة")}
        aria-label={t("Toggle column visibility", "شغّل وطفّي الأعمدة")}
      >
        <Eye className="w-3.5 h-3.5" />
      </button>
      )}

      {open && (
        <div className="absolute top-full right-0 mt-1 w-48 py-2 bg-[var(--card-bg)] rounded-xl shadow-xl border border-[var(--card-border)] z-50 animate-in fade-in slide-in-from-top-2 duration-150">
          <div className="px-3 pb-1.5 text-xs font-semibold text-foreground/70">
            {t("Columns", "الأعمدة")}
          </div>
          {MERCHANT_COLUMNS.map((col) => (
            <label
              key={col.id}
              className={cn(
                "flex items-center gap-2 px-3 py-1.5 text-xs cursor-pointer hover:bg-foreground/[0.03] transition-colors",
                col.locked && "opacity-50 cursor-not-allowed"
              )}
            >
              <input
                type="checkbox"
                checked={!hiddenSet.has(col.id)}
                onChange={() => !col.locked && onToggle(col.id)}
                disabled={col.locked}
                className="w-3.5 h-3.5 rounded border-[var(--card-border)] accent-[var(--primary)]"
              />
              <span className="text-foreground/80">{lang === "ar" ? (MERCHANT_COLUMN_LABEL_AR[col.id] ?? col.label) : col.label}</span>
            </label>
          ))}
          {hiddenColumns.length > 0 && (
            <button
              onClick={onReset}
              className="w-full px-3 py-1.5 mt-1 text-xs text-[var(--primary)] hover:text-foreground font-medium text-center hover:bg-foreground/[0.03] transition-colors"
            >
              {t("Show All", "بيّن الكل")}
            </button>
          )}
        </div>
      )}
    </div>
  );
});
