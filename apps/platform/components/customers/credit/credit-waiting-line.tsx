"use client";

import { HandCoins } from "lucide-react";
import { useCreditCard } from "@/hooks/use-customer-credit";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { formatIQD } from "@/lib/utils";
import type { Order } from "@/types/order";

interface CreditWaitingLineProps {
    order: Pick<Order, "status" | "abandoned_cart_at" | "phone" | "price">;
    /** Sorry credit the order already took. */
    credit: number;
}

/**
 * On a checkout nobody finished: its customer holds sorry credit, and it comes
 * off by itself once staff make an order of it (orders_settle_credit). Said
 * before, so staff can tell the customer the price they will pay.
 */
export function CreditWaitingLine({ order, credit }: CreditWaitingLineProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const unfinished = Boolean(order.abandoned_cart_at) && (order.status === "pending_checkout" || order.status === "no_response") && credit === 0;
    const { data: card } = useCreditCard(order.phone, unfinished);
    const amount = Math.min(card?.left_iqd ?? 0, Number(order.price) || 0);
    if (!unfinished || amount <= 0) return null;
    return (
        <p className="mt-2 flex items-start gap-1.5 text-[12.5px] font-semibold leading-snug text-[#6a2a35] max-md:text-[15px] dark:text-[#ffd29a]" data-credit-waiting="">
            <HandCoins className="mt-px size-4 shrink-0" aria-hidden="true" />
            <bdi dir={dir}>{t("credit.order.waiting", { amount: formatIQD(amount) })}</bdi>
        </p>
    );
}
