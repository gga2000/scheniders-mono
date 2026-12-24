"use client";

import { useRef, useCallback } from "react";
import { useWindowVirtualizer } from "@tanstack/react-virtual";
import { cn } from "@/lib/utils";
import type { AdminTenant, TableDensity, MerchantColumnId, SortConfig } from "@/types/admin";
import { isSortableMerchantColumn } from "@/lib/merchant-sort";
import { MERCHANT_COLUMNS, planLabel, STATUS_LABELS } from "@/types/admin";
import {
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  Star,
  ExternalLink,
  Heart,
  Flame,
} from "lucide-react";
import { CopyableText } from "@/components/shared/copyable-text";
import { LockedChip } from "./locked-chip";
import { healthChipClass, listChurnRisk } from "@/lib/merchant-health";
import { formatCount, formatWhen } from "@/lib/format";
import { cityName } from "@/lib/shop-city";
import { useConsoleLang, useT, type ConsoleLang, type Translate } from "@/lib/console-lang";
import { MERCHANT_COLUMN_LABEL_AR } from "./merchant-column-visibility";

/** The Arabic twin of STATUS_LABELS, for the Merchants views. */
export const STATUS_LABELS_AR: Record<string, string> = {
  trial: "تجربة",
  active: "فعّال",
  limited: "متوقف",
  suspended: "موقوف",
  cancelled: "طلع",
};

/** The plan's name: plan names stay as they are, only "(no billing)" is said in Arabic. */
export function planText(plan: string, lang: ConsoleLang): string {
  return lang === "ar" && plan === "internal" ? "Internal (بلا رسوم)" : planLabel(plan);
}

/** "متجر واحد"، "متجرين"، "3 متاجر"، "11 متجر": Iraqi counting, no tanween past ten. */
export function shopsAr(n: number): string {
  if (n === 1) return "متجر واحد";
  if (n === 2) return "متجرين";
  if (n >= 3 && n <= 10) return `${formatCount(n)} متاجر`;
  return `${formatCount(n)} متجر`;
}

/** Each column's share of the row, for its header and its cells alike: chips and the shop's name need more than a count does. */
const COLUMN_SHARE: Record<MerchantColumnId, number> = {
  business: 2.3,
  plan: 1,
  status: 1.4,
  city: 1.15,
  balance: 1.65,
  orders: 0.85,
  health: 0.9,
  revenue: 1.5,
  lastActive: 1,
  tags: 1.05,
  sparkline: 1.1,
  actions: 0.75,
};

/** Headers too long for their column, said short; the whole name is their hover title. */
const HEADER_SHORT: Partial<Record<MerchantColumnId, { en: string; ar: string }>> = {
  orders: { en: "Orders, 30\u00a0d", ar: "طلبات 30\u00a0يوم" },
  revenue: { en: "Fees, 30\u00a0d", ar: "رسوم 30\u00a0يوم" },
};

const DENSITY_CONFIG: Record<TableDensity, { rowHeight: number; cellPy: string; fontSize: string }> = {
  compact: { rowHeight: 52, cellPy: "py-1.5", fontSize: "text-xs" },
  comfortable: { rowHeight: 68, cellPy: "py-2.5", fontSize: "text-xs" },
  spacious: { rowHeight: 84, cellPy: "py-3.5", fontSize: "text-xs" },
};

const STATUS_PILL: Record<string, string> = {
  active:
    "bg-gradient-to-br from-emerald-400 to-teal-500 text-white shadow-sm shadow-emerald-500/30 ring-1 ring-white/20",
  trial:
    "bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-sm shadow-amber-500/30 ring-1 ring-white/20",
  limited:
    "bg-gradient-to-br from-yellow-400 to-amber-500 text-white shadow-sm shadow-yellow-500/30 ring-1 ring-white/20",
  suspended:
    "bg-gradient-to-br from-rose-500 to-red-500 text-white shadow-sm shadow-rose-500/30 ring-1 ring-white/20",
  cancelled:
    "bg-gradient-to-br from-slate-400 to-slate-500 text-white shadow-sm shadow-slate-500/30 ring-1 ring-white/20",
};

const STATUS_DOT: Record<string, string> = {
  active: "bg-white/90",
  trial: "bg-white/90",
  limited: "bg-white/90",
  suspended: "bg-white/90",
  cancelled: "bg-white/80",
};

/** Our own shops in slate; every plan a shop pays for in sky, as the card's plan chip. */
export const planPill = (plan: string) =>
  plan === "internal"
    ? "bg-gradient-to-br from-slate-400 to-slate-500 text-white shadow-sm shadow-slate-500/30 ring-1 ring-white/20"
    : "bg-gradient-to-br from-sky-400 to-cyan-500 text-white shadow-sm shadow-sky-500/30 ring-1 ring-white/20";

/** The plan in a small chip's room: "Internal" without its "(no billing)". */
export const shortPlan = (plan: string) => (plan === "internal" ? "Internal" : planLabel(plan));


interface VirtualizedMerchantTableProps {
  merchants: AdminTenant[];
  density: TableDensity;
  hiddenColumns: string[];
  columnOrder: MerchantColumnId[];
  sortConfig: SortConfig[];
  selectedMerchants: Set<string>;
  starredMerchants: string[];
  focusedIndex: number | null;
  onToggleSelect: (id: string) => void;
  onToggleSort: (column: string, append?: boolean) => void;
  onToggleStar: (id: string) => void;
  onOpenDetail: (id: string) => void;
  onSelectWithShift: (index: number, shiftKey: boolean) => void;
}

export function VirtualizedMerchantTable({
  merchants,
  density,
  hiddenColumns,
  columnOrder,
  sortConfig,
  selectedMerchants,
  starredMerchants,
  focusedIndex,
  onToggleSelect,
  onToggleSort,
  onToggleStar,
  onOpenDetail,
  onSelectWithShift,
}: VirtualizedMerchantTableProps) {
  const lang = useConsoleLang();
  const t = useT();
  const listRef = useRef<HTMLDivElement>(null);
  const cfg = DENSITY_CONFIG[density];
  const hiddenSet = new Set(hiddenColumns);
  const starredSet = new Set(starredMerchants);

  const visibleColumns = columnOrder.filter((id) => !hiddenSet.has(id));

  const virtualizer = useWindowVirtualizer({
    count: merchants.length,
    estimateSize: () => cfg.rowHeight,
    overscan: 10,
    scrollMargin: listRef.current?.offsetTop ?? 0,
  });

  const getSortInfo = useCallback((column: string) => {
    const idx = sortConfig.findIndex((s) => s.column === column);
    if (idx === -1) return null;
    return { direction: sortConfig[idx].direction, rank: sortConfig.length > 1 ? idx + 1 : null };
  }, [sortConfig]);

  const handleHeaderClick = (col: string, e: React.MouseEvent) => {
    onToggleSort(col, e.shiftKey);
  };

  return (
    <div ref={listRef} className="pastel-card overflow-hidden">
      <div className="sticky top-0 z-10 bg-[var(--card-bg)]/95 backdrop-blur-md border-b border-[var(--card-border)]">
        <div className="flex items-center pr-3">
          <div className="w-10 shrink-0 px-3 py-3" />
          <div className="w-10 shrink-0 px-1 py-3" />

          {visibleColumns.map((colId) => {
            const colDef = MERCHANT_COLUMNS.find((c) => c.id === colId);
            if (!colDef) return null;
            const label = lang === "ar" ? (MERCHANT_COLUMN_LABEL_AR[colId] ?? colDef.label) : colDef.label;
            const sortInfo = getSortInfo(colId);
            const isNumeric = ["balance", "orders", "health", "revenue", "actions"].includes(colId);
            const headerClass = cn(
              "flex-1 min-w-0 px-1.5 py-3 text-xs font-black text-foreground/70 select-none flex items-center gap-1",
              isNumeric && "justify-end",
            );

            // Orders, fees and last active are counted per page: no header to press.
            if (!isSortableMerchantColumn(colId)) {
              return (
                <div key={colId} className={headerClass} style={{ flexGrow: COLUMN_SHARE[colId] }}>
                  <span title={label}>{t(HEADER_SHORT[colId]?.en ?? label, HEADER_SHORT[colId]?.ar ?? label)}</span>
                </div>
              );
            }

            return (
              <button
                type="button"
                key={colId}
                onClick={(e) => handleHeaderClick(colId, e)}
                style={{ flexGrow: COLUMN_SHARE[colId] }}
                className={cn(headerClass, "group cursor-pointer hover:text-foreground/80 transition-colors")}
              >
                <span title={label}>{t(HEADER_SHORT[colId]?.en ?? label, HEADER_SHORT[colId]?.ar ?? label)}</span>
                {sortInfo ? (
                  <span className="flex items-center gap-0.5">
                    {sortInfo.direction === "asc" ? (
                      <ArrowUp className="w-3 h-3 text-foreground" />
                    ) : (
                      <ArrowDown className="w-3 h-3 text-foreground" />
                    )}
                    {sortInfo.rank && (
                      <span className="text-xs font-black text-foreground/70 bg-foreground/10 rounded-full min-w-[18px] h-[18px] px-1 leading-none flex items-center justify-center">
                        {sortInfo.rank}
                      </span>
                    )}
                  </span>
                ) : (
                  <ArrowUpDown className="w-3 h-3 opacity-0 group-hover:opacity-30" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div style={{ height: virtualizer.getTotalSize(), position: "relative" }}>
        {virtualizer.getVirtualItems().map((virtualRow) => {
          const m = merchants[virtualRow.index];
          if (!m) return null;
          const isSelected = selectedMerchants.has(m.id);
          const isStarred = starredSet.has(m.id);
          const isFocused = focusedIndex === virtualRow.index;
          const healthScore = m.staff_health_score;
          const churn = listChurnRisk(m);

          return (
            <div
              key={m.id}
              data-index={virtualRow.index}
              ref={virtualizer.measureElement}
              className={cn(
                "absolute left-0 w-full flex items-center pr-3 border-b border-[var(--card-border)]/60 transition-colors",
                isSelected && "bg-[var(--primary)]/[0.04] ring-2 ring-inset ring-[var(--primary)]",
                isFocused && !isSelected && "ring-2 ring-inset ring-[var(--primary)]/40",
                !isSelected && !isFocused && "hover:bg-foreground/[0.025]",
              )}
              style={{
                top: 0,
                transform: `translateY(${virtualRow.start - virtualizer.options.scrollMargin}px)`,
                height: cfg.rowHeight,
              }}
            >
              <div className={cn("w-10 shrink-0 px-3", cfg.cellPy)}>
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => onSelectWithShift(virtualRow.index, false)}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (e.shiftKey) {
                      e.preventDefault();
                      onSelectWithShift(virtualRow.index, true);
                    }
                  }}
                  className="w-4 h-4 rounded border-[var(--card-border)] accent-[var(--primary)] cursor-pointer"
                />
              </div>

              <div className={cn("w-10 shrink-0 px-1", cfg.cellPy)}>
                <button
                  onClick={() => onToggleStar(m.id)}
                  className="p-0.5 rounded transition-colors"
                  aria-label={isStarred ? t("Unstar", "شيل النجمة") : t("Star", "حط نجمة")}
                >
                  <Star
                    className={cn(
                      "w-3.5 h-3.5 transition-colors",
                      isStarred
                        ? "fill-amber-400 text-amber-400"
                        : "text-foreground/20 hover:text-foreground/40"
                    )}
                  />
                </button>
              </div>

              {visibleColumns.map((colId) => {
                const isNumeric = ["balance", "orders", "health", "revenue", "actions"].includes(colId);
                return (
                  <div
                    key={colId}
                    className={cn(
                      "flex-1 min-w-0 px-1.5 flex items-center",
                      cfg.cellPy,
                      cfg.fontSize,
                      isNumeric && "justify-end",
                    )}
                    style={{ flexGrow: COLUMN_SHARE[colId] }}
                  >
                    {renderCell(colId, m, healthScore, churn, onOpenDetail, lang, t)}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function renderCell(
  colId: string,
  m: AdminTenant,
  healthScore: number,
  churn: boolean,
  onOpenDetail: (id: string) => void,
  lang: ConsoleLang,
  t: Translate,
): React.ReactNode {
  switch (colId) {
    case "business": {
      const logoBg = m.branding?.primary_color || "#1E1E1E";
      return (
        <div className="flex items-center gap-2.5 min-w-0 w-full">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center text-white font-black text-xs shrink-0 ring-1 ring-black/5 shadow-sm"
            style={{ backgroundColor: logoBg }}
          >
            {m.business_name.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <button
              onClick={() => onOpenDetail(m.id)}
              title={m.business_name}
              className="font-black text-foreground tracking-tight truncate name-dir block max-w-full hover:underline text-left text-[13px] leading-tight"
            >
              {m.business_name}
            </button>
            <div className="flex min-w-0 text-xs text-foreground/70 mt-0.5">
              {m.contact_email ? (
                <CopyableText value={m.contact_email} className="text-xs text-foreground/70" />
              ) : (
                <CopyableText value={m.slug} className="text-xs text-foreground/70" />
              )}
            </div>
          </div>
        </div>
      );
    }

    case "plan":
      return (
        <span
          className={cn(
            "px-2.5 py-0.5 rounded-full text-xs font-black w-fit",
            planPill(m.plan),
          )}
          title={planText(m.plan, lang)}
        >
          {shortPlan(m.plan)}
        </span>
      );

    case "status":
      if (m.billing_lock) return <LockedChip lock={m.billing_lock} />;
      return (
        <span
          className={cn(
            "px-2.5 py-0.5 rounded-full text-xs font-black flex items-center gap-1 w-fit",
            STATUS_PILL[m.status],
          )}
        >
          <span className={cn("w-1.5 h-1.5 rounded-full", STATUS_DOT[m.status])} />
          {lang === "ar" ? STATUS_LABELS_AR[m.status] : STATUS_LABELS[m.status]}
        </span>
      );

    case "city":
      return (
        <span className="text-foreground/70 flex min-w-0 items-center gap-1 font-medium">
          {m.city ? (
            <span className="min-w-0 truncate name-dir" title={m.city}>{cityName(m.city, lang)}</span>
          ) : (
            <span className="text-foreground/70">—</span>
          )}
        </span>
      );

    case "balance": {
      const balance = m.wallet?.balance_iqd ?? 0;
      return (
        <span className="font-black tabular-nums text-foreground text-[13px]">
          {formatCount(balance)}
          <span className="text-xs font-bold text-foreground/70 ml-1">IQD</span>
        </span>
      );
    }

    case "orders": {
      // Real orders, last 30 days: the card's number. The usage row counts what was billed.
      const orders = m.orders_30d ?? 0;
      return (
        <span className="font-black tabular-nums text-foreground text-[13px]">
          {formatCount(orders)}
        </span>
      );
    }

    case "health":
      return (
        <span className="flex items-center gap-1 justify-end">
          {churn && <Flame className="w-3 h-3 text-rose-500" />}
          <span
            className={cn(
              "inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-xs font-black tabular-nums",
              healthChipClass(healthScore),
            )}
          >
            <Heart className="w-2.5 h-2.5" />
            {healthScore}
          </span>
        </span>
      );

    case "revenue": {
      return (
        <span className="font-black tabular-nums text-foreground/85 text-[13px]">
          {formatCount(m.fees_30d)}
          <span className="text-xs font-bold text-foreground/70 ml-1">IQD</span>
        </span>
      );
    }

    case "lastActive":
      return (
        <span className="text-foreground/70 text-xs font-medium">
          {m.last_active_at ? formatWhen(m.last_active_at, undefined, lang) : <span className="text-foreground/70">—</span>}
        </span>
      );

    case "tags":
      if (!m.tags || m.tags.length === 0) {
        return <span className="text-foreground/70">—</span>;
      }
      return (
        <div className="flex items-center gap-1 flex-wrap">
          {m.tags.slice(0, 3).map((tag) => (
            <span
              key={tag}
              className="px-1.5 py-0.5 rounded-md bg-foreground/[0.06] text-xs font-bold text-foreground/70 truncate max-w-[80px]"
             title={tag}>
              {tag}
            </span>
          ))}
          {m.tags.length > 3 && (
            <span className="text-xs text-foreground/70 font-bold">+{m.tags.length - 3}</span>
          )}
        </div>
      );

    case "sparkline":
      if (!m.order_sparkline || m.order_sparkline.length === 0) return null;
      return <MiniSparkline data={m.order_sparkline} />;

    case "actions":
      return (
        <button
          onClick={() => onOpenDetail(m.id)}
          className="p-1.5 rounded-lg text-foreground/70 hover:text-foreground hover:bg-foreground/5 transition-colors"
          aria-label={t("View details", "شوف التفاصيل")}
        >
          <ExternalLink className="w-3.5 h-3.5" />
        </button>
      );

    default:
      return null;
  }
}

function MiniSparkline({ data }: { data: number[] }) {
  const max = Math.max(...data, 1);
  const w = 64;
  const h = 20;
  const points = data.map((v, i) => {
    const x = (i / (data.length - 1)) * w;
    const y = h - (v / max) * h;
    return `${x},${y}`;
  });

  const trend = data[data.length - 1] >= (data[data.length - 4] ?? 0);
  const stroke = trend ? "rgb(16 185 129)" : "rgb(244 63 94)";

  return (
    <svg width={w} height={h} className="shrink-0 opacity-80" viewBox={`0 0 ${w} ${h}`}>
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points.join(" ")}
      />
    </svg>
  );
}
