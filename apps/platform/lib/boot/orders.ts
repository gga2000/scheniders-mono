import { z } from "zod";
import { baghdadDayKey, windowFromDateFilter, type OrderWindow } from "@/lib/order-window";
import { windowWantsPreview } from "@/lib/orders/list-preview";
import type { FirstRow } from "@/lib/boot/first-rows";
import type { FirstPhone } from "@/lib/boot/first-text";
import { RUN_STATUSES } from "@/lib/orders/order-run";
import type { Order } from "@/types/order";

/**
 * The first-load read of the orders list. On /orders the head script
 * (lib/boot/script.ts) asks /api/boot/orders for the list the page will open
 * on, while the page's code downloads, unless this device already holds a saved
 * copy of that list (lib/orders/persisted-book.ts). It is a request of its own,
 * so it never holds up the session answer (/api/boot).
 */

const DaySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Sent in place of the saved status when the saved filter also narrows by something else (a city, a product…). */
export const NARROWED = "+";

/**
 * The saved filter of each user who has used this device:
 * `[userId, dateFrom, dateTo, status]`, empty when not set. A page opened
 * before the status was sent has three parts.
 */
const SavedFiltersSchema = z.array(z.tuple([
    z.string().max(64), DaySchema.or(z.literal("")), DaySchema.or(z.literal("")), z.string().max(40).optional(),
])).max(5);

/** The view the page opens on for one user. */
export interface OpeningView {
    from: string;
    to: string;
    status: string;
    /** Filtered by more than dates and status: only the page works that list out. */
    narrowed: boolean;
}

/** The view `userId` opens on: their saved filter, else today's orders. Null when the request does not parse. */
export function openingView(savedFilters: string | null, userId: string, now: number): OpeningView | null {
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
    const [, from, to, status] = parsed.data.find(([user]) => user === userId) ?? [userId, today, today, ""];
    // A page from before the status was sent does not say, so its view is not known.
    return { from, to, status: status || "all", narrowed: status === undefined || status === NARROWED };
}

/**
 * The window of the opening view. Null when the list is not one this read
 * serves: a wide window, which the page loads in stages of its own.
 */
export function bootOrdersWindow(view: OpeningView): NonNullable<OrderWindow> | null {
    const window = windowFromDateFilter(view.from, view.to);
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
    /** For a phone's page: how many orders wait for a call, whatever day they arrived. Absent on a tab without calls. */
    calls: z.object({ status: z.enum(RUN_STATUSES), count: z.number() }).optional(),
});
export type BootOrders = z.infer<typeof BootOrdersSchema>;

/** What the server answers: the list, and its top as text for the loading outlines (lib/boot/first-rows.ts, first-phone-orders.ts), which the head script alone reads. */
export type BootOrdersAnswer = BootOrders & { first: FirstRow[] | FirstPhone };

/** An answer older than this is not used: the list is opened long after the page load that asked for it. */
export const BOOT_ORDERS_MAX_AGE_MS = 60_000;

/** The global the head script leaves the pending list on. */
export const BOOT_ORDERS_GLOBAL = "__fermiBootOrders";
