"use client";

import { formatIQD, cn } from "@/lib/utils";
import { Tag, Truck } from "lucide-react";
import { DeliveryNoteLine } from "../delivery-note-line";
import type { OrderCardModel } from "../use-order-card-model";

/** Share of the price before the discount, as a whole percent (1-99; 0 when there is nothing to show). */
export function discountPercent(before: number | null, discount: number): number {
    if (!before || before <= 0 || discount <= 0) return 0;
    return Math.min(99, Math.max(1, Math.round((discount / before) * 100)));
}

/**
 * Money on the new card (Ali, rounds 3 and 7): label, then the struck price
 * before the discount with the red %-pill to its left, the total alone and
 * big, the discount amount under it. Paid orders and returns as before.
 */
export function NewCardPrice({ m }: { m: OrderCardModel }) {
    const { delivery, discountAmount, isReturn, listTotal, order, orderReasonInfo, t, totalBeforeDiscount } = m;
    const paid = order.payment_status === "paid" || order.payment_status === "prepaid";
    const pct = discountPercent(totalBeforeDiscount, discountAmount);
    const pill = "inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 font-mono font-bold text-rose-700 dark:border-rose-400/30 dark:bg-rose-400/10 dark:text-rose-300";

    return (
        <div data-card-area="money" data-card-price="" className="flex w-[140px] flex-shrink-0 flex-col items-end justify-center gap-0.5 self-stretch whitespace-nowrap pt-8 text-right @min-[1260px]/new-card:w-[150px]">
            <p data-card-price-part="label" className="text-[11px] text-muted dark:text-[#A1A1A1]">{t("orders.card.total")}</p>
            {paid ? (
                <>
                    <p className="text-lg font-bold text-emerald-600 dark:text-[#00FFAA]">{t("orders.card.paid")}</p>
                    <p className="font-mono text-xs text-muted dark:text-[#A1A1A1]">{formatIQD(isReturn ? -listTotal : listTotal)}</p>
                </>
            ) : (
                <>
                    {totalBeforeDiscount !== null && (
                        <span data-card-price-part="was" className="flex items-center gap-1.5">
                            {pct > 0 && <span dir="ltr" className={cn(pill, "px-1.5 text-[11px]")}>−{pct}%</span>}
                            <span className="font-mono text-xs text-muted line-through decoration-red-400 decoration-2">{formatIQD(totalBeforeDiscount)}</span>
                        </span>
                    )}
                    <p
                        data-card-price-part="total"
                        className={cn(
                            "text-[22px] font-bold leading-tight tracking-tight tabular-nums",
                            isReturn ? "text-red-600 dark:text-rose-400" : "text-foreground dark:text-[#00FFAA]",
                        )}
                    >
                        {formatIQD(listTotal)}
                    </p>
                    {totalBeforeDiscount !== null && discountAmount > 0 && (
                        <span data-card-price-part="saved" className={cn(pill, "px-2 py-0.5 text-[11px]")}>
                            <Tag className="h-3 w-3" aria-hidden="true" />
                            {formatIQD(-discountAmount)}
                        </span>
                    )}
                </>
            )}
            <DeliveryNoteLine note={delivery} className="mt-0.5" />
            {isReturn && orderReasonInfo && orderReasonInfo.deliveryDeduction > 0 && (
                <div className="mt-1 flex items-center gap-1 rounded border border-rose-100 bg-rose-50 px-1.5 py-0.5 text-[11px] font-bold text-rose-600">
                    <Truck className="h-2.5 w-2.5" />
                    {t("orders.card.deliveryDeduction", { amount: formatIQD(orderReasonInfo.deliveryDeduction) })}
                </div>
            )}
        </div>
    );
}
