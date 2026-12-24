import { reportError } from "@/lib/report-error";
import { BOOT_ORDERS_GLOBAL, BootOrdersSchema, type BootOrders } from "@/lib/boot/orders";
import type { BootFetchResult } from "@/lib/boot/schema";

declare global {
    interface Window {
        [BOOT_ORDERS_GLOBAL]?: Promise<BootFetchResult>;
    }
}

/** An answer older than this is not used: the list is opened long after the page load that asked for it. */
export const BOOT_ORDERS_MAX_AGE_MS = 60_000;

/**
 * This page load's first orders list (lib/boot/orders.ts), taken once, when it
 * is the list `want` names. Null when none was asked for or sent, or it is for
 * another user, shop or window: the page then reads its list as it always did.
 */
export async function takeBootOrders(want: { userId: string; tenantId: string; windowKey: string }): Promise<BootOrders | null> {
    if (typeof window === "undefined") return null;
    const pending = window[BOOT_ORDERS_GLOBAL];
    delete window[BOOT_ORDERS_GLOBAL];
    if (!pending) return null;
    const result = await pending;
    if (result.status !== 200 || Date.now() - result.at > BOOT_ORDERS_MAX_AGE_MS) return null;
    const parsed = BootOrdersSchema.safeParse(result.body);
    if (!parsed.success) {
        // The server and this code disagree on the answer's shape: a bug to fix, so it is reported.
        reportError(new Error("first-load orders list has an unexpected shape"), {
            tags: { area: "boot", kind: "contract" },
            extra: { issues: parsed.error.issues.slice(0, 10) },
        });
        return null;
    }
    const list = parsed.data;
    const wanted = list.userId === want.userId && list.tenantId === want.tenantId && list.windowKey === want.windowKey
        && list.rows.every((row) => row.tenant_id === want.tenantId);
    return wanted ? list : null;
}
