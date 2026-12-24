"use client";

import { PhoneCall, UserCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";
import { orderSelfConfirm } from "@/lib/orders/self-confirm";
import type { Order } from "@/types/order";
import { PulseDot } from "./pulse-dot";

/** Before the shop confirmed it itself. */
const WAITING: ReadonlySet<string> = new Set(["new", "contacted", "no_response"]);

/**
 * The shopper confirmed their own details on the thank-you page. Always its
 * own mark, never the shop's «مؤكد»: blue when the number already received an
 * order here, amber with a phone when it is new or flagged and still needs
 * the call (with a dot that beats, so it is not missed). Gone once the shop confirmed or closed the order.
 */
export function SelfConfirmedChip({ order, className }: { order: Order; className?: string }) {
    const { t } = useLanguage();
    const trust = orderSelfConfirm(order);
    if (!trust || !WAITING.has(order.status)) return null;
    const call = trust === "call";
    const Icon = call ? PhoneCall : UserCheck;
    return (
        <span
            data-self-confirmed={trust}
            title={t(call ? "orders.selfConfirm.callTip" : "orders.selfConfirm.knownTip")}
            className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold",
                call
                    ? "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-200"
                    : "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-400/30 dark:bg-sky-400/15 dark:text-sky-200",
                className,
            )}
        >
            {call && <PulseDot className="h-1.5 w-1.5 text-amber-500" />}
            <Icon className="h-3 w-3" aria-hidden="true" />
            <bdi>{t(call ? "orders.selfConfirm.call" : "orders.selfConfirm.known")}</bdi>
        </span>
    );
}
