"use client";

import { useRef } from "react";
import { useWindowVirtualizer } from "@tanstack/react-virtual";
import { cn } from "@/lib/utils";
import { STATUS_LABELS, type AdminTenant, type SortConfig } from "@/types/admin";
import { isSortableMerchantColumn } from "@/lib/merchant-sort";
import {
  ArrowUp,
  ArrowDown,
  Star,
  Heart,
  MapPin,
} from "lucide-react";
import { CopyableText } from "@/components/shared/copyable-text";
import { LockedChip } from "./locked-chip";
import { healthChipClass } from "@/lib/merchant-health";
import { formatCount, formatDay, formatIQD, formatWhen } from "@/lib/format";
import { cityName } from "@/lib/shop-city";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { planPill, planText, shortPlan, STATUS_LABELS_AR } from "./virtualized-merchant-table";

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



interface SheetColumn {
  id: string;
  label: string;
  labelAr: string;
  width: string;
  align: string;
  sticky?: boolean;
}

const SHEET_COLUMNS: SheetColumn[] = [
  { id: "row", label: "#", labelAr: "#", width: "w-12", align: "text-center" },
  { id: "business", label: "Business", labelAr: "المتجر", width: "w-[220px]", align: "text-left", sticky: true },
  { id: "slug", label: "Slug", labelAr: "الرابط", width: "w-[130px]", align: "text-left" },
  { id: "plan", label: "Plan", labelAr: "الباقة", width: "w-28", align: "text-center" },
  { id: "status", label: "Status", labelAr: "الحالة", width: "w-28", align: "text-center" },
  { id: "city", label: "City", labelAr: "المدينة", width: "w-[110px]", align: "text-left" },
  { id: "email", label: "Email", labelAr: "الإيميل", width: "w-[200px]", align: "text-left" },
  { id: "phone", label: "Phone", labelAr: "الموبايل", width: "w-[140px]", align: "text-left" },
  { id: "balance", label: "Balance", labelAr: "الرصيد", width: "w-[110px]", align: "text-right" },
  { id: "charged", label: "Charged", labelAr: "المخصوم", width: "w-[110px]", align: "text-right" },
  { id: "topped_up", label: "Topped up", labelAr: "المشحون", width: "w-[120px]", align: "text-right" },
  { id: "orders", label: "Orders, 30 days", labelAr: "الطلبات، 30 يوم", width: "w-28", align: "text-right" },
  { id: "team", label: "Team", labelAr: "الفريق", width: "w-16", align: "text-right" },
  { id: "health", label: "Health", labelAr: "الصحة", width: "w-24", align: "text-center" },
  { id: "revenue", label: "Our fees, 30 days", labelAr: "رسومنا، 30 يوم", width: "w-[120px]", align: "text-right" },
  { id: "lastActive", label: "Last active", labelAr: "آخر نشاط", width: "w-[110px]", align: "text-left" },
  { id: "tags", label: "Tags", labelAr: "الوسوم", width: "w-[160px]", align: "text-left" },
  { id: "created", label: "Created", labelAr: "انضم", width: "w-[110px]", align: "text-left" },
];

const ROW_HEIGHT = 44;

/**
 * The tick, the star and the shop's name stay while the row slides under them,
 * so they need a solid ground: the card's white mixed with the row's own tint.
 */
const stayGround = (selected: boolean, striped: boolean) =>
  selected
    ? "bg-[color-mix(in_srgb,var(--primary)_4%,var(--card-bg))]"
    : cn(
        striped ? "bg-[color-mix(in_srgb,var(--foreground)_1.2%,var(--card-bg))]" : "bg-[var(--card-bg)]",
        "group-hover/row:bg-[color-mix(in_srgb,var(--foreground)_2.5%,var(--card-bg))]",
      );

interface MerchantSheetViewProps {
  merchants: AdminTenant[];
  sortConfig: SortConfig[];
  selectedMerchants: Set<string>;
  starredMerchants: string[];
  onToggleSelect: (id: string) => void;
  onToggleSort: (column: string, append?: boolean) => void;
  onToggleStar: (id: string) => void;
  onOpenDetail: (id: string) => void;
  onSelectWithShift: (index: number, shiftKey: boolean) => void;
}

export function MerchantSheetView({
  merchants,
  sortConfig,
  selectedMerchants,
  starredMerchants,
  onToggleSelect,
  onToggleSort,
  onToggleStar,
  onOpenDetail,
  onSelectWithShift,
}: MerchantSheetViewProps) {
  const lang = useConsoleLang();
  const t = useT();
  const listRef = useRef<HTMLDivElement>(null);
  const starredSet = new Set(starredMerchants);

  const virtualizer = useWindowVirtualizer({
    count: merchants.length,
    estimateSize: () => ROW_HEIGHT,
    overscan: 15,
    scrollMargin: listRef.current?.offsetTop ?? 0,
  });

  const getSortDir = (col: string) => {
    const s = sortConfig.find((c) => c.column === col);
    return s?.direction ?? null;
  };

  return (
    <div ref={listRef} className="pastel-card overflow-hidden">
      <div className="overflow-x-auto">
        <div className="sticky top-0 z-10 bg-[var(--card-bg)]/95 backdrop-blur-md border-b border-[var(--card-border)] flex items-center min-w-max">
          <div className="w-10 self-stretch shrink-0 sticky left-0 z-20 bg-[var(--card-bg)]" />
          <div className="w-8 self-stretch shrink-0 sticky left-10 z-20 bg-[var(--card-bg)]" />

          {SHEET_COLUMNS.map((col) => {
            const dir = getSortDir(col.id);
            // Orders, team, fees and last active are counted per page: they do not sort.
            const sortable = isSortableMerchantColumn(col.id);
            return (
              <div
                key={col.id}
                onClick={sortable ? (e) => onToggleSort(col.id, e.shiftKey) : undefined}
                className={cn(
                  "shrink-0 px-2 py-2.5 text-xs font-black text-foreground/70 select-none flex items-center gap-1 border-r border-[var(--card-border)]/50 transition-colors",
                  col.width,
                  col.align === "text-right" && "justify-end",
                  col.align === "text-center" && "justify-center",
                  sortable && "cursor-pointer hover:text-foreground/80",
                  col.sticky && "sticky left-[72px] z-20 bg-[var(--card-bg)]",
                )}
              >
                <span>{lang === "ar" ? col.labelAr : col.label}</span>
                {dir === "asc" && <ArrowUp className="w-2.5 h-2.5 text-foreground" />}
                {dir === "desc" && <ArrowDown className="w-2.5 h-2.5 text-foreground" />}
              </div>
            );
          })}
        </div>

        <div style={{ height: virtualizer.getTotalSize(), position: "relative" }}>
          {virtualizer.getVirtualItems().map((virtualRow) => {
            const m = merchants[virtualRow.index];
            if (!m) return null;
            const isSelected = selectedMerchants.has(m.id);
            const isStarred = starredSet.has(m.id);
            const healthScore = m.staff_health_score;
            const logoBg = m.branding?.primary_color || "#1E1E1E";

            const ground = stayGround(isSelected, virtualRow.index % 2 === 1);

            return (
              <div
                key={m.id}
                data-index={virtualRow.index}
                ref={virtualizer.measureElement}
                className={cn(
                  "group/row absolute left-0 w-full flex items-center min-w-max border-b border-[var(--card-border)]/50 transition-colors text-xs",
                  isSelected
                    ? "bg-[var(--primary)]/[0.04] outline-2 -outline-offset-2 outline-[var(--primary)]"
                    : "hover:bg-foreground/[0.025]",
                  virtualRow.index % 2 === 1 && !isSelected && "bg-foreground/[0.012]",
                )}
                style={{
                  top: 0,
                  transform: `translateY(${virtualRow.start - virtualizer.options.scrollMargin}px)`,
                  height: ROW_HEIGHT,
                }}
              >
                <div className={cn("w-10 h-full shrink-0 px-2 sticky left-0 z-10 flex items-center transition-colors", ground)}>
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => onToggleSelect(m.id)}
                    onClick={(e) => {
                      if (e.shiftKey) {
                        e.preventDefault();
                        onSelectWithShift(virtualRow.index, true);
                      }
                    }}
                    className="w-3.5 h-3.5 rounded border-[var(--card-border)] accent-[var(--primary)] cursor-pointer"
                  />
                </div>

                <div className={cn("w-8 h-full shrink-0 px-1 sticky left-10 z-10 flex items-center transition-colors", ground)}>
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
                          : "text-foreground/20 hover:text-foreground/40",
                      )}
                    />
                  </button>
                </div>

                <div className="w-12 shrink-0 px-2 text-center text-foreground/70 tabular-nums font-bold">
                  {virtualRow.index + 1}
                </div>

                <div className={cn("w-[220px] h-full shrink-0 px-2 sticky left-[72px] z-10 flex items-center gap-2 border-r border-[var(--card-border)]/30 transition-colors", ground)}>
                  <div
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-white font-black text-xs shrink-0 ring-1 ring-black/5 shadow-sm"
                    style={{ backgroundColor: logoBg }}
                  >
                    {m.business_name.charAt(0).toUpperCase()}
                  </div>
                  <button
                    onClick={() => onOpenDetail(m.id)}
                    title={m.business_name}
                    className="min-w-0 font-black text-foreground tracking-tight truncate name-dir hover:underline text-left text-xs leading-tight"
                  >
                    {m.business_name}
                  </button>
                </div>

                <div className="w-[130px] shrink-0 px-2 truncate border-r border-[var(--card-border)]/30 flex items-center">
                  <CopyableText
                    value={m.slug}
                    className="text-xs text-foreground/70 max-w-full"
                  />
                </div>

                <div className="w-28 shrink-0 px-2 flex items-center justify-center border-r border-[var(--card-border)]/30">
                  <span
                    className={cn(
                      "px-2 py-0.5 rounded-full text-xs font-black w-fit",
                      planPill(m.plan),
                    )}
                    title={planText(m.plan, lang)}
                  >
                    {shortPlan(m.plan)}
                  </span>
                </div>

                <div className="w-28 shrink-0 px-2 flex items-center justify-center border-r border-[var(--card-border)]/30">
                  {m.billing_lock ? (
                    <LockedChip lock={m.billing_lock} />
                  ) : (
                    <span
                      className={cn(
                        "px-2 py-0.5 rounded-full text-xs font-black flex items-center gap-1 w-fit",
                        STATUS_PILL[m.status],
                      )}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-white/90" />
                      {lang === "ar" ? STATUS_LABELS_AR[m.status] : STATUS_LABELS[m.status]}
                    </span>
                  )}
                </div>

                <div className="w-[110px] shrink-0 px-2 flex items-center gap-1 border-r border-[var(--card-border)]/30">
                  {m.city ? (
                    <span className="text-foreground/70 flex min-w-0 items-center gap-1 font-medium">
                      <MapPin className="w-2.5 h-2.5 shrink-0 text-foreground/30" />
                      <span className="min-w-0 truncate name-dir" title={m.city}>{cityName(m.city, lang)}</span>
                    </span>
                  ) : (
                    <span className="text-foreground/70">—</span>
                  )}
                </div>

                <div className="w-[200px] shrink-0 px-2 truncate border-r border-[var(--card-border)]/30 flex items-center">
                  {m.contact_email ? (
                    <CopyableText
                      value={m.contact_email}
                      className="text-xs text-foreground/70 max-w-full"
                    />
                  ) : (
                    <span className="text-foreground/70">—</span>
                  )}
                </div>

                <div className="w-[140px] shrink-0 px-2 truncate border-r border-[var(--card-border)]/30 flex items-center">
                  {m.contact_phone ? (
                    <CopyableText
                      value={m.contact_phone}
                      className="text-xs text-foreground/70 tabular-nums max-w-full"
                    />
                  ) : (
                    <span className="text-foreground/70">—</span>
                  )}
                </div>

                <div className="w-[110px] shrink-0 px-2 flex items-center justify-end border-r border-[var(--card-border)]/30">
                  <span className="font-black tabular-nums text-foreground text-xs">
                    {formatCount(m.wallet?.balance_iqd ?? 0)}
                    <span className="text-xs font-bold text-foreground/70 ml-1">IQD</span>
                  </span>
                </div>

                <div className="w-[110px] shrink-0 px-2 flex items-center justify-end text-foreground/70 tabular-nums font-bold border-r border-[var(--card-border)]/30">
                  {formatIQD(m.wallet?.total_charged_iqd ?? 0)}
                </div>

                <div className="w-[120px] shrink-0 px-2 flex items-center justify-end text-foreground/70 tabular-nums font-bold border-r border-[var(--card-border)]/30">
                  {formatIQD(m.wallet?.total_topped_up_iqd ?? 0)}
                </div>

                <div className="w-28 shrink-0 px-2 flex items-center justify-end font-black tabular-nums text-foreground border-r border-[var(--card-border)]/30">
                  {formatCount(m.orders_30d ?? 0)}
                </div>

                <div className="w-16 shrink-0 px-2 flex items-center justify-end font-bold tabular-nums text-foreground/70 border-r border-[var(--card-border)]/30">
                  {m.team_members ?? "\u2014"}
                </div>

                <div className="w-24 shrink-0 px-2 flex items-center justify-center border-r border-[var(--card-border)]/30">
                  <span
                    className={cn(
                      "inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-xs font-black tabular-nums",
                      healthChipClass(healthScore),
                    )}
                  >
                    <Heart className="w-2.5 h-2.5" />
                    {healthScore}
                  </span>
                </div>

                <div className="w-[120px] shrink-0 px-2 flex items-center justify-end tabular-nums text-foreground/85 font-black border-r border-[var(--card-border)]/30">
                  {formatCount(m.fees_30d)}
                  <span className="text-xs font-bold text-foreground/70 ml-1">IQD</span>
                </div>

                <div className="w-[110px] shrink-0 px-2 flex items-center text-foreground/70 text-xs font-medium border-r border-[var(--card-border)]/30">
                  {m.last_active_at ? formatWhen(m.last_active_at, undefined, lang) : <span className="text-foreground/70">—</span>}
                </div>

                <div className="w-[160px] shrink-0 px-2 flex items-center gap-1 border-r border-[var(--card-border)]/30">
                  {m.tags && m.tags.length > 0 ? (
                    <>
                      {m.tags.slice(0, 2).map((tag) => (
                        <span
                          key={tag}
                          className="px-1.5 py-0.5 rounded-md bg-foreground/[0.06] text-xs font-bold text-foreground/70 truncate max-w-[70px]"
                         title={tag}>
                          {tag}
                        </span>
                      ))}
                      {m.tags.length > 2 && (
                        <span className="text-xs text-foreground/70 font-bold">
                          +{m.tags.length - 2}
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="text-foreground/70">—</span>
                  )}
                </div>

                <div className="w-[110px] shrink-0 px-2 flex items-center text-foreground/70 text-xs font-medium tabular-nums">
                  {formatDay(m.created_at, undefined, lang)}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
