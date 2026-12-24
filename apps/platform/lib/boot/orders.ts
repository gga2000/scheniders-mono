import { z } from "zod";
import { baghdadDayKey, windowFromDateFilter, type OrderWindow } from "@/lib/order-window";
import { windowWantsPreview } from "@/lib/orders/list-preview";
import type { Order } from "@/types/order";

/**
 * The first-load read of the orders list. On /orders the head script
 * (lib/boot/script.ts) asks /api/boot/orders for the list the page will open
 * on, while the page's code downloads, unless this device already holds a saved
 * copy of that list (lib/orders/persisted-book.ts). It is a request of its own,
 * so it never holds up the session answer (/api/boot).
 */

const DaySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** The saved date filter of each user who has used this device: `[userId, dateFrom, dateTo]`, empty when not set. */
const SavedFiltersSchema = z.array(z.tuple([z.string().max(64), DaySchema.or(z.literal("")), DaySchema.or(z.literal(""))])).max(5);

/**
 * The window the page will open on for `userId`: their saved filter, else
 * today. Null when the list is not one this read serves: a request that does
 * not parse, or a wide window, which the page loads in stages of its own.
 */
export function bootOrdersWindow(savedFilters: string | null, userId: string, now: number): NonNullable<OrderWindow> | null {
    let raw: unknown;
    try {
        raw = JSON.parse(savedFilters ?? "[]");
    } catch {
        // Not JSON: nothing to serve, and the page reads its list itself.
        return null;
    }
    const parsed = SavedFiltersSchema.safeParse(raw);
    if (!parsed.success) return null;
    const today = baghdadDayKey(now);
    const [, from, to] = parsed.data.find(([user]) => user === userId) ?? [userId, today, today];
    const window = windowFromDateFilter(from, to);
    return window && !windowWantsPreview(window) ? window : null;
}

const RowSchema = z.looseObject({ id: z.string(), tenant_id: z.string(), created_at: z.string() });

export const BootOrdersSchema = z.object({
    v: z.literal(1),
    userId: z.string(),
    tenantId: z.string(),
    windowKey: z.string(),
    /** Server `updated_at` read before the rows: they are complete up to it. */
    mark: z.string().nullable(),
    /** The list's rows as `readNarrowWindow` returns them. */
    rows: z.custom<Order[]>((value) => z.array(RowSchema).safeParse(value).success),
});
export type BootOrders = z.infer<typeof BootOrdersSchema>;

/** The global the head script leaves the pending list on. */
export const BOOT_ORDERS_GLOBAL = "__fermiBootOrders";
