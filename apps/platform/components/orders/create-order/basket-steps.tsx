"use client";

import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { useBasketLinks } from "@/hooks/use-basket-links";
import { useClock } from "@/hooks/use-quiet-moment";
import { basketAgo, type SentBasket } from "@/lib/orders/basket-list";
import { cn } from "@/lib/utils";
import type { CreateOrderModel } from "./use-create-order-model";

const minuteNow = () => Math.floor(Date.now() / 60_000);

/** How far a basket just sent got: saved, opened, ordered. It moves by itself while it is on the screen. `large` on a phone. */
export function BasketSteps({ m, basket, large = false }: { m: CreateOrderModel; basket: SentBasket; large?: boolean }) {
    const { t } = m;
    const now = useClock(minuteNow) * 60_000;
    const { data: rows } = useBasketLinks({ enabled: true, watching: true });
    const row = rows?.find((r) => r.id === basket.id);
    // Opened since this send, not since an earlier one of the same basket.
    const openedAt = row?.last_opened_at && Date.parse(row.last_opened_at) > Date.parse(row.sent_at) ? row.last_opened_at : null;
    const orderId = row?.order_id;
    return (
        <ol className="flex flex-col">
            <Step large={large} done title={t("orders.baskets.step.saved")}>
                {basket.customerName ? t("orders.baskets.step.savedFor", { name: basket.customerName }) : t("orders.baskets.step.savedNow")}
            </Step>
            <Step large={large} done={openedAt !== null} title={t("orders.baskets.step.opened")}>
                {openedAt ? basketAgo(openedAt, now, t) : t("orders.baskets.step.openedLater")}
            </Step>
            <Step large={large} done={!!row?.ordered_at} title={t("orders.baskets.step.ordered")} last>
                {orderId ? (
                    <button type="button" onClick={() => m.viewOrder(orderId)} className={cn("font-bold text-green-700 underline underline-offset-4 dark:text-green-400", large && "-my-2 min-h-11 text-[16px]")}>
                        {t("orders.baskets.viewOrder")}
                    </button>
                ) : t("orders.baskets.step.orderedLater")}
            </Step>
        </ol>
    );
}

function Step({ done, title, last = false, large, children }: { done: boolean; title: string; last?: boolean; large: boolean; children: ReactNode }) {
    return (
        <li className="flex gap-3">
            <span aria-hidden="true" className="flex flex-col items-center">
                <span className={cn("flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full transition-colors duration-300", done ? "bg-[var(--button-success)] text-white" : "border-2 border-[var(--ow-line,var(--card-border))]")}>
                    {done && <Check className="h-3.5 w-3.5" strokeWidth={3.5} />}
                </span>
                {!last && <span className={cn("min-h-[26px] w-0.5 flex-1 transition-colors duration-300", done ? "bg-[#bfe9cd] dark:bg-green-500/40" : "bg-[var(--card-border)]")} />}
            </span>
            <span className={cn("pt-px", !last && "pb-3")}>
                <span className={cn("block font-bold", large ? "text-[17px]" : "text-[15px]", done ? "text-foreground" : large ? "text-[var(--foreground-muted)]" : "text-muted")}>{title}</span>
                <span className={cn("block", large ? "text-[14px] text-[var(--foreground-muted)]" : "text-[12.5px] text-muted")}>{children}</span>
            </span>
        </li>
    );
}
