"use client";

import { cn } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";
import type { Order } from "@/types/order";
import { PulseDot } from "./pulse-dot";

/** The shopper asked for something on their order page and waits for an answer. */
export function ShopperRequestChip({ request, className }: { request: Order["shopper_request"]; className?: string }) {
    const { t } = useLanguage();
    if (!request) return null;
    return (
        <span
            data-shopper-request={request}
            title={t("orders.shopperRequest.tip")}
            className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold",
                "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-400/30 dark:bg-rose-400/15 dark:text-rose-200",
                className,
            )}
        >
            <PulseDot className="h-1.5 w-1.5 text-rose-500" />
            <bdi>{t(`orders.shopperRequest.chip.${request}`)}</bdi>
        </span>
    );
}
