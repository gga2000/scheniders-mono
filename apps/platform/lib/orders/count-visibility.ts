import type { RiskLevel } from "@/types/order";

// =============================================
// COUNT VISIBILITY
//
// Every count on /orders is the length of the list its click opens, taken over
// the hook's list (useOrderFilters). That promise only holds while the list on
// screen IS the hook's list, unrefined, for the window the filter names. When
// it is not, the counts are hidden ("—"), never substituted from
// get_orders_aggregates, whose predicates differ:
//
//   search        the list is server hits across every status and date; a
//                 chip click does not narrow them.
//   archived      the desktop list shows archived orders; counts are over the
//                 active ones.
//   uncovered     the rows are for another window (first load, a window
//                 change in flight, cancelled or failed, sign-out).
//   queue open    «معالجة» / «راجع», or the orders waiting from before today,
//                 lists one queue across every date. The
//                 chips stay true (picking a filter leaves the queue), but
//                 the Flagged card and risk badge are counted over the
//                 queue's rows while their click leaves it, so they hide.
//   refinement    a column filter, the duplicates toggle, the due-today toggle
//                 or the risk filter narrows the list after the hook; a chip
//                 click keeps the refinement, so the chip would overstate it.
//
// A badge is exempt from its own refinement: the due-today badge counts the
// list that toggle opens, as does the risk badge for the risk filter.
// =============================================

export interface CountContext {
    /** useOrderFilters' countViewFacts (deferred, from the list's render). */
    facts: { ready: boolean; statusIsAll: boolean; windowIsAll: boolean; transitReady: boolean };
    /** Desktop archive view (deferred); always false on mobile. */
    archived: boolean;
    /** Any table column filter (deferred); always false on mobile. */
    columnFilter: boolean;
    /** The risk filter (deferred). */
    riskLevel: RiskLevel | undefined;
    /** The duplicates-only toggle (deferred); false on mobile, where it does not filter. */
    duplicatesOnly: boolean;
    /** The due-today toggle (deferred). */
    dueToday: boolean;
    /** The stuck-in-transit toggle (deferred). Optional: mobile has no such list filter. */
    stuckTransit?: boolean;
    /** The scheduled-for-another-day toggle (deferred). Optional: mobile has no such list filter. */
    scheduledLater?: boolean;
    /** The payment-not-checked toggle (deferred). Optional: mobile has no such list filter. */
    paymentUnchecked?: boolean;
    /** The came-in-while-locked toggle (deferred). Optional: mobile has no such list filter. */
    lockTime?: boolean;
    /** The WhatsApp-not-sent toggle (deferred). Optional: mobile has no such list filter. */
    whatsappUnsent?: boolean;
    /** A Prime row filter in transit (deferred). Optional: mobile has no such list filter. */
    primeBucket?: boolean;
    /** A Prime queue, or the orders waiting from before today, is open (deferred). */
    queueOpen?: boolean;
}

export interface CountVisibility {
    /** Status chips, pipeline, status cards, Needs Attention (urgent / no response / returns), product and channel chips. */
    chips: boolean;
    /** The «قيد التوصيل» chip: `chips`, and its own read across dates has answered. */
    transitChip: boolean;
    dueTodayBadge: boolean;
    riskBadge: boolean;
    /** Needs Attention: Flagged (it opens the risk filter). */
    flaggedCard: boolean;
}

export function countVisibility(c: CountContext): CountVisibility {
    const base = c.facts.ready && !c.archived;
    const refined = ({ exceptDue = false, exceptRisk = false } = {}) =>
        c.columnFilter || c.duplicatesOnly || !!c.stuckTransit || !!c.scheduledLater || !!c.paymentUnchecked || !!c.lockTime || !!c.whatsappUnsent || !!c.primeBucket || (!exceptDue && c.dueToday) || (!exceptRisk && c.riskLevel !== undefined);
    return {
        chips: base && !refined(),
        transitChip: base && !refined() && c.facts.transitReady,
        dueTodayBadge: base && !refined({ exceptDue: true }),
        // Turning the risk filter on also clears the status (dates stay), so
        // with it off the badge equals that list only on the All tab.
        riskBadge: base && !c.queueOpen && !refined({ exceptRisk: true }) &&
            (c.riskLevel !== undefined || c.facts.statusIsAll),
        flaggedCard: base && !c.queueOpen && !refined({ exceptRisk: true }),
    };
}

/**
 * The list's own length — the header count, the mobile number badge — is a
 * count of the list too: shown only while the list is the whole window, or
 * the server's search hits. Never over the All Orders preview
 * (lib/orders/list-preview.ts) or another window's rows still on screen.
 */
export function listCountVisible(c: { listCovered: boolean; searching: boolean }): boolean {
    return c.listCovered || c.searching;
}
