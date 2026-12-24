"use client";

import { BlacklistFailedNote } from "@/components/orders/blacklist-failed-note";
import { useOrdersContext } from "@/components/providers/orders-provider";

/** The note above the orders list; nothing at all while the blocked list is fine. */
export function OrdersBlacklistNote() {
    const { blacklistFailed, retryBlacklist } = useOrdersContext();
    return blacklistFailed ? <BlacklistFailedNote onRetry={retryBlacklist} className="mb-3" /> : null;
}
