import type { RefundOrderRow } from "@/hooks/use-refund-analytics";

export interface ReturnGroup {
    name: string;
    /** Returns, not pieces. */
    count: number;
    value: number;
}

export interface ReturnBreakdown {
    /** Returns filed inside the period. */
    cameBack: number;
    /** Why, what and from where they came back, the most common first. */
    reasons: ReturnGroup[];
    products: ReturnGroup[];
    cities: ReturnGroup[];
    /** Every return listed with no reason written, open ones from before the period too. */
    missing: RefundOrderRow[];
}

/**
 * What the database writes on what came back of an order delivered in part
 * (split_order_atomic). It names the event; nobody wrote why.
 */
const SPLIT_RETURN = "Partial Return";

/**
 * Only the order's reason field counts: its notes hold what the courier is
 * told («استرجاع المنتج من الزبون…»), which says nothing about why.
 */
function writtenReason(row: RefundOrderRow): string | null {
    const reason = row.reason?.trim();
    return reason && reason !== SPLIT_RETURN ? reason : null;
}

/** Each group counts a return once, whatever its lines. */
function groupReturns(rows: readonly RefundOrderRow[], groupsOf: (row: RefundOrderRow) => ReadonlyMap<string, number>): ReturnGroup[] {
    const groups = new Map<string, ReturnGroup>();
    for (const row of rows) {
        for (const [name, value] of groupsOf(row)) {
            const group = groups.get(name) ?? { name, count: 0, value: 0 };
            group.count += 1;
            group.value += value;
            groups.set(name, group);
        }
    }
    return [...groups.values()].sort((a, b) => b.count - a.count || b.value - a.value);
}

/** The Returns tab's boxes. All of them count the same returns as its headline: paid back, still open or failed. */
export function returnBreakdown(rows: readonly RefundOrderRow[]): ReturnBreakdown {
    const came = rows.filter((row) => row.in_period);
    return {
        cameBack: came.length,
        reasons: groupReturns(came, (row) => {
            const reason = writtenReason(row);
            return new Map(reason ? [[reason, row.price]] : []);
        }),
        products: groupReturns(came, (row) => {
            const values = new Map<string, number>();
            for (const line of row.lines) values.set(line.name, (values.get(line.name) ?? 0) + line.value);
            return values;
        }),
        cities: groupReturns(came, (row) => new Map([[row.governorate, row.price]])),
        missing: rows.filter((row) => writtenReason(row) === null),
    };
}
