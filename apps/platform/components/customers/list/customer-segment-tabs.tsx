"use client";

import { Ban, CalendarPlus, Crown, Moon, ShieldAlert, Clock, Truck, Users, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";
import { FIRST_DELIVERY_DOT, valueTierKey, type ValueTier, type RiskLevel } from "@/lib/customer-reliability";
import { Tooltip } from "@/components/ui/tooltip";
import type { useCustomerDashboardStats } from "@/hooks/use-paginated-customers";
import { PlanTabLock } from "@/components/plans/plan-gate";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import { useUpgradeStore } from "@/store/use-upgrade-store";

type Stats = NonNullable<ReturnType<typeof useCustomerDashboardStats>["data"]>;

export type ValueFilter = ValueTier | "all";
export type RiskFilter = RiskLevel | "all";
/** Cohorts that are not a value or risk level: they filter on dates and the first delivery. */
export type LaneSegment = "vipsQuiet" | "new" | "firstDelivery";

export type SegmentId =
    | "all" | "vips" | "dormantVips" | "highRisk" | "caution" | "blocked" | "newThisMonth" | "firstDelivery";

export interface SegmentState {
    value: ValueFilter;
    risk: RiskFilter;
    lane: LaneSegment | null;
    sort?: { by: string; order: "asc" | "desc" };
}

interface SegDef {
    id: SegmentId;
    /** Colour dot; the same colour the value/risk pills use. */
    dot?: string;
    /** A glyph instead of a dot, where a dot would be too close to a neighbour's (Blocked next to High risk). */
    glyph?: React.ComponentType<{ className?: string }>;
    state: SegmentState;
    count: (s: Stats) => number;
}

/** The Orders-page look of each view (the wide cards' «كروت» view): a tinted chip with its own icon. */
const ORDERS_LOOK: Record<SegmentId, { Icon: React.ComponentType<{ className?: string }>; tone: string }> = {
    all: { Icon: Users, tone: "bg-stone-100 text-stone-800 dark:bg-white/10 dark:text-white" },
    vips: { Icon: Crown, tone: "bg-purple-100 text-purple-800 dark:bg-purple-500/15 dark:text-purple-200" },
    dormantVips: { Icon: Moon, tone: "bg-indigo-100 text-indigo-800 dark:bg-indigo-500/15 dark:text-indigo-200" },
    highRisk: { Icon: ShieldAlert, tone: "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-200" },
    caution: { Icon: Clock, tone: "bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200" },
    blocked: { Icon: Ban, tone: "bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300" },
    newThisMonth: { Icon: CalendarPlus, tone: "bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-200" },
    firstDelivery: { Icon: Truck, tone: "bg-teal-100 text-teal-800 dark:bg-teal-500/15 dark:text-teal-200" },
};

const SEGMENTS: SegDef[] = [
    { id: "all", state: { value: "all", risk: "all", lane: null }, count: (s) => s.total_customers },
    { id: "vips", dot: "bg-purple-500", state: { value: "vip", risk: "all", lane: null }, count: (s) => s.val_vip },
    // Dormant VIPs: the VIP cohort with no order in 30 days, oldest first.
    { id: "dormantVips", dot: "bg-indigo-400", state: { value: "vip", risk: "all", lane: "vipsQuiet", sort: { by: "last_order_date", order: "asc" } }, count: (s) => s.vips_quiet_count },
    { id: "highRisk", dot: "bg-rose-500", state: { value: "all", risk: "high", lane: null }, count: (s) => s.risk_high },
    { id: "caution", dot: "bg-amber-500", state: { value: "all", risk: "caution", lane: null }, count: (s) => s.risk_caution },
    { id: "blocked", glyph: Ban, state: { value: "all", risk: "blocked", lane: null }, count: (s) => s.risk_blocked },
    { id: "newThisMonth", dot: "bg-blue-500", state: { value: "all", risk: "all", lane: "new" }, count: (s) => s.new_this_month },
    { id: "firstDelivery", dot: FIRST_DELIVERY_DOT, state: { value: "all", risk: "all", lane: "firstDelivery" }, count: (s) => s.first_delivery_pending_count },
];

/** Which saved view (if any) the current filter state corresponds to. */
/** The views that read value and risk, Team's customer insights. */
const INSIGHT_SEGMENTS: readonly SegmentId[] = ["vips", "dormantVips", "highRisk", "caution"];

function activeSegment(cur: { value: ValueFilter; risk: RiskFilter; lane: LaneSegment | null }): SegmentId | null {
    const match = SEGMENTS.find((seg) =>
        seg.state.value === cur.value && seg.state.risk === cur.risk && (seg.state.lane ?? null) === cur.lane);
    return match?.id ?? null;
}

const LANE_SEGMENT: Record<LaneSegment, SegmentId> = {
    vipsQuiet: "dormantVips",
    new: "newThisMonth",
    firstDelivery: "firstDelivery",
};

type Translate = ReturnType<typeof useLanguage>["t"];

function segmentLabel(id: SegmentId, t: Translate): string {
    return t(`customers.segment.${id}`, {
        all: "All", vips: "VIP", dormantVips: "Dormant VIPs", highRisk: "High risk", caution: "Needs confirming",
        blocked: "Blocked", newThisMonth: "New, 30 days", firstDelivery: "First delivery",
    }[id]);
}

/**
 * Names a filter state no saved view matches, e.g. "Value: Good" or
 * "COD: High risk · Value: VIP", from the same labels as the pills. The risk
 * axis is named "COD" alone: its levels already say "risk" ("High risk",
 * "خطر مرتفع"), so the full axis name would repeat the word.
 */
export function describeFilter(cur: SegmentState, t: Translate): string {
    const parts: string[] = [];
    if (cur.risk !== "all") parts.push(`${t("customers.segment.riskAxis")}: ${t(`customers.risk.${cur.risk}`)}`);
    if (cur.value !== "all") parts.push(`${t("customers.value.label")}: ${t(valueTierKey(cur.value))}`);
    if (cur.lane) parts.push(segmentLabel(LANE_SEGMENT[cur.lane], t));
    return parts.join(" · ");
}

/**
 * The list's one row of saved views. Each view carries its count once, so the
 * page never prints the same number twice. A filter state no view matches
 * (a hand-edited or old link) shows as a removable pill that names the filter.
 */
export function CustomerSegmentTabs({
    stats, current, onSelect, look = "classic",
}: {
    /** "orders": the bigger tinted chips of the Orders page status row, shown with the wide cards. */
    look?: "classic" | "orders";
    stats: Stats;
    current: SegmentState;
    onSelect: (state: SegmentState, id: SegmentId) => void;
}) {
    const { t } = useLanguage();
    // The value and risk views are Team's customer insights; Start sees their counts with the lock.
    const insights = usePlanFeature("customers.insights");
    const showUpgrade = useUpgradeStore((s) => s.show);
    const active = activeSegment(current);
    const label = (id: SegmentId): string => segmentLabel(id, t);
    const all = SEGMENTS[0];

    return (
        <nav data-guide="customer-groups" data-look={look} aria-label={t("customers.title")} className={cn("flex items-center flex-wrap", look === "orders" ? "gap-2" : "gap-1")}>
            {SEGMENTS.map((seg, index) => {
                const isActive = active === seg.id;
                const count = seg.count(stats);
                const locked = !insights.allowed && INSIGHT_SEGMENTS.includes(seg.id);
                // An empty actionable view is noise; All and VIP always show.
                if (count === 0 && !isActive && seg.id !== "all" && seg.id !== "vips") return null;
                return (
                    // Each view says the rule it filters by, so "Dormant VIPs" or "Needs confirming" is never a guess.
                    <Tooltip
                        key={seg.id}
                        side="bottom"
                        align={index < SEGMENTS.length / 2 ? "start" : "end"}
                        content={<span dir="auto" className="block text-start">{t(`customers.segment.rule.${seg.id}`)}</span>}
                        contentClassName="w-max max-w-64 rounded-lg bg-foreground text-background text-xs font-medium leading-snug px-2.5 py-1.5 shadow-lg"
                    >
                        {look === "orders" ? (
                            <OrdersLookChip
                                id={seg.id}
                                label={label(seg.id)}
                                count={count}
                                active={isActive}
                                locked={locked}
                                onClick={() => (locked ? showUpgrade("customers.insights") : onSelect(seg.state, seg.id))}
                            />
                        ) : (
                        <button
                            onClick={() => (locked ? showUpgrade("customers.insights") : onSelect(seg.state, seg.id))}
                            aria-pressed={isActive}
                            className={cn(
                                "inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-[13px] font-semibold whitespace-nowrap transition-colors border",
                                isActive
                                    ? "bg-foreground text-background border-foreground"
                                    : "bg-(--card-bg) text-foreground border-(--card-border) hover:bg-muted/30",
                            )}
                        >
                            {seg.glyph ? (
                                <seg.glyph className={cn("w-3.5 h-3.5 shrink-0", isActive ? "text-background" : "text-rose-700 dark:text-rose-400")} aria-hidden />
                            ) : seg.dot && <span className={cn("w-2 h-2 rounded-full shrink-0", seg.dot)} aria-hidden />}
                            {label(seg.id)}
                            <span className={cn("text-xs tabular-nums font-medium", isActive ? "text-background/70" : "text-muted-foreground")}>
                                {count.toLocaleString("en-US")}
                            </span>
                            {locked && <PlanTabLock feature="customers.insights" />}
                        </button>
                        )}
                    </Tooltip>
                );
            })}
            {active === null && (
                <button
                    onClick={() => onSelect(all.state, all.id)}
                    className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-[13px] font-semibold whitespace-nowrap bg-foreground text-background"
                    title={t("customers.segment.clear", "Clear filter")}
                >
                    {/* dir="auto": an Arabic "label: value · label: value" keeps each colon beside its own word. */}
                    <span dir="auto">{describeFilter(current, t) || t("customers.segment.custom", "Custom filter")}</span>
                    <X className="w-3.5 h-3.5" aria-hidden />
                    <span className="sr-only">{t("customers.segment.clear", "Clear filter")}</span>
                </button>
            )}
        </nav>
    );
}

/** One saved view in the Orders look: icon, name and a count bubble on the view's tint; the open view gets a dark ring. */
function OrdersLookChip({ id, label, count, active, locked, onClick }: {
    id: SegmentId;
    label: string;
    count: number;
    active: boolean;
    locked: boolean;
    onClick: () => void;
}) {
    const { Icon, tone } = ORDERS_LOOK[id];
    return (
        <button
            onClick={onClick}
            aria-pressed={active}
            className={cn(
                "inline-flex h-11 items-center gap-2 rounded-2xl px-4 text-[14px] font-bold whitespace-nowrap transition-shadow",
                tone,
                active ? "ring-2 ring-foreground ring-offset-2 ring-offset-(--card-bg)" : "hover:shadow-[0_2px_8px_rgba(0,0,0,0.08)]",
            )}
        >
            <Icon className="h-4 w-4 shrink-0" aria-hidden />
            {label}
            <span className="rounded-full bg-white/70 px-2 py-px font-mono text-[12px] tabular-nums dark:bg-white/10">
                {count.toLocaleString("en-US")}
            </span>
            {locked && <PlanTabLock feature="customers.insights" />}
        </button>
    );
}
