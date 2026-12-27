import type { SupabaseClient } from "@supabase/supabase-js";
import { resolveStaleContacted } from "@/hooks/use-auto-no-response";
import { windowCacheKey } from "@/lib/order-window";
import { callsOn, dueCalls, type RunStatus } from "@/lib/orders/order-run";
import { readAllInStatus, readLatestUpdatedAt, readNarrowWindow } from "@/lib/orders/window-read";
import { readProfileRow } from "@/lib/session-context";
import { firstPhoneOrders } from "@/lib/boot/first-phone-orders";
import { firstRows } from "@/lib/boot/first-rows";
import { bootOrdersWindow, openingView, type BootOrders, type BootOrdersAnswer } from "@/lib/boot/orders";

/** What tells whether an order is to be called now. */
const CALL_COLUMNS = "id, status, is_return, scheduled_date, created_at, last_contacted_at";

/** How many orders of the shop wait for a call in `status` now, whatever day they arrived: the number a run over them starts with (hooks/use-order-run.ts). */
async function countCalls(client: SupabaseClient, tenantId: string, status: RunStatus, now: number): Promise<NonNullable<BootOrders["calls"]>> {
    const waiting = await readAllInStatus(client, tenantId, [status], CALL_COLUMNS);
    return { status, count: dueCalls(status, resolveStaleContacted(waiting, now), now).length };
}

/**
 * The orders list the signed-in user's page opens on, or null when there is
 * none to send (no shop, or a window the page loads itself). The shop is the
 * one their profile has open, never one the request names, and every read runs
 * under RLS as that user. Throws when a read fails: the page then reads the
 * list itself. `phone`: the first text is worded for the phone's page, which
 * also shows how many orders wait for a call.
 */
export async function readBootOrders(
    client: SupabaseClient, userId: string, savedFilters: string | null, now: number, phone = false,
): Promise<BootOrdersAnswer | null> {
    const view = openingView(savedFilters, userId, now);
    const window = view && bootOrdersWindow(view);
    if (!window) return null;
    const read = await readProfileRow(client, userId);
    if (read.kind === "failed") throw new Error(`profile read failed: ${read.message}`);
    const tenantId = read.kind === "row" ? read.profile.current_tenant_id : null;
    if (!tenantId) return null;
    const readList = async () => {
        // The mark first: a change landing between the two reads is then read again by the page's catch-up.
        const mark = await readLatestUpdatedAt(client, tenantId);
        return { mark, rows: await readNarrowWindow(client, tenantId, window) };
    };
    const toCall = phone && !view.narrowed ? callsOn(view.status) : null;
    const [{ mark, rows }, calls] = await Promise.all([readList(), toCall ? countCalls(client, tenantId, toCall, now) : undefined]);
    // As the page shows them.
    const shown = resolveStaleContacted(rows, now);
    const first = phone ? firstPhoneOrders(shown, view, { hasOrders: mark !== null, calls }, now) : firstRows(shown, view, now);
    return { v: 1, userId, tenantId, windowKey: windowCacheKey(window), mark, rows, calls, first };
}
