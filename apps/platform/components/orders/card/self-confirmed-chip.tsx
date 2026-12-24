"use client";

import { PhoneCall, UserCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";
import { orderSelfConfirm } from "@/lib/orders/self-confirm";
import type { Order } from "@/types/order";

/** Before the shop confirmed it itself. */
const WAITING: ReadonlySet<string> = new Set(["new", "contacted", "no_response"]);

/**
 * The shopper confirmed their own details on the thank-you page. Always its
 * own mark, never the shop's «مؤكد»: blue when the number already received an
 * order here, amber with a phone when it is new or flagged and still needs
 * the call (its phone breathes, so it is not missed). Gone once the shop confirmed or closed the order.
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
                "inline-flex h-6 items-center gap-1.5 rounded-full border pl-0.5 pr-2.5 text-[11px] font-bold",
                call
                    ? "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-200"
                    : "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-400/30 dark:bg-sky-400/15 dark:text-sky-200",
                className,
            )}
        >
            <span aria-hidden="true" className={cn("relative flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full text-white", call ? "bg-amber-600" : "bg-sky-600")}>
                {call && <span className="absolute -inset-1 animate-attention rounded-full bg-amber-500/35" />}
                <Icon className="relative h-2.5 w-2.5" strokeWidth={2.75} />
            </span>
            <bdi>{t(call ? "orders.selfConfirm.call" : "orders.selfConfirm.known")}</bdi>
        </span>
    );
}
