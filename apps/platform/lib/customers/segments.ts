import { Ban } from "lucide-react";
import type { ComponentType } from "react";
import type { useCustomerDashboardStats } from "@/hooks/use-paginated-customers";
import type { useLanguage } from "@/hooks/use-language";
import { FIRST_DELIVERY_DOT, valueTierKey, type RiskLevel, type ValueTier } from "@/lib/customer-reliability";

// The saved views of the Customers list, the same on the computer's page and the phone's.

export type Stats = NonNullable<ReturnType<typeof useCustomerDashboardStats>["data"]>;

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

export interface SegDef {
    id: SegmentId;
    /** Colour dot; the same colour the value/risk pills use. */
    dot?: string;
    /** A glyph instead of a dot, where a dot would be too close to a neighbour's (Blocked next to High risk). */
    glyph?: ComponentType<{ className?: string }>;
    state: SegmentState;
    count: (s: Stats) => number;
}

export const SEGMENTS: SegDef[] = [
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

/** The views that read value and risk, Team's customer insights. */
export const INSIGHT_SEGMENTS: readonly SegmentId[] = ["vips", "dormantVips", "highRisk", "caution"];

/** Which saved view (if any) the current filter state corresponds to. */
export function activeSegment(cur: { value: ValueFilter; risk: RiskFilter; lane: LaneSegment | null }): SegmentId | null {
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

export function segmentLabel(id: SegmentId, t: Translate): string {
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
