/** One row of `order_status_history`, oldest first. */
export interface OrderStatusChange {
    order_id: string;
    /** Null on the row written when the order was created. */
    from_status: string | null;
    /** The person's display name (their email when they have none), or the name of a system actor. */
    changed_by: string | null;
}

interface RosterMember {
    id: string;
    email: string;
    display_name: string | null;
}

/**
 * Who moved each order last ("By employee"): order id → employee id. The history
 * names people by text, so a change counts only when that name belongs to exactly
 * one member. Changes by the courier sync, the bot or the system credit nobody
 * and do not take the order away from the person who moved it before.
 */
export function lastTouchedBy(changes: readonly OrderStatusChange[], roster: readonly RosterMember[]): Map<string, string> {
    const byName = new Map<string, string | null>();
    for (const member of roster) {
        for (const name of new Set([member.display_name?.trim(), member.email])) {
            if (name) byName.set(name, byName.has(name) ? null : member.id);
        }
    }
    const touched = new Map<string, string>();
    for (const change of changes) {
        if (change.from_status === null) continue;
        const employeeId = byName.get(change.changed_by?.trim() ?? "");
        if (employeeId) touched.set(change.order_id, employeeId);
    }
    return touched;
}
