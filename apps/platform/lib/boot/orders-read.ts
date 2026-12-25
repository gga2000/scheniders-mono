import type { SupabaseClient } from "@supabase/supabase-js";
import { windowCacheKey } from "@/lib/order-window";
import { readLatestUpdatedAt, readNarrowWindow } from "@/lib/orders/window-read";
import { readProfileRow } from "@/lib/session-context";
import { firstPhoneOrders } from "@/lib/boot/first-phone-orders";
import { firstRows } from "@/lib/boot/first-rows";
import { bootOrdersWindow, openingView, type BootOrdersAnswer } from "@/lib/boot/orders";

/**
 * The orders list the signed-in user's page opens on, or null when there is
 * none to send (no shop, or a window the page loads itself). The shop is the
 * one their profile has open, never one the request names, and every read runs
 * under RLS as that user. Throws when a read fails: the page then reads the
 * list itself. `phone`: the first text is worded for the phone's page.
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
    // The mark first: a change landing between the two reads is then read again by the page's catch-up.
    const mark = await readLatestUpdatedAt(client, tenantId);
    const rows = await readNarrowWindow(client, tenantId, window);
    const first = phone ? firstPhoneOrders(rows, view, mark !== null, now) : firstRows(rows, view, now);
    return { v: 1, userId, tenantId, windowKey: windowCacheKey(window), mark, rows, first };
}
