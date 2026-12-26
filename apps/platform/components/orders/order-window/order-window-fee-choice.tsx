"use client";

import { Truck } from "lucide-react";
import { giftPaidBySender } from "@scheniders/shared";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useLiveOffers } from "@/hooks/use-live-offers";
import { useStoreShipping } from "@/hooks/use-store-shipping";
import { isPrepaid } from "@/lib/order-money";
import { governorateChanged } from "@/lib/orders/edit-delivery-fee";
import { inTheShop } from "@/lib/orders/edit-merge";
import { shopDeliveryFee } from "@/lib/orders/shop-delivery-fee";
import { cn, formatIQD } from "@/lib/utils";
import type { OrderDetailsView } from "../order-details/use-order-details-model";
import { OW_CHIP_BTN, OW_ON } from "./ui";

/**
 * The order goes to another governorate, whose delivery price is not the one
 * on the order: both fees, and the person picks (Ali, 26 Dec 2026). The fee
 * on the order stays until they do. Not on an order that left the shop, was
 * paid up front, or is a refund or replacement, whose amounts are agreed.
 */
export function OrderWindowFeeChoice({ m }: { m: OrderDetailsView }) {
    const { order, formData } = m;
    const paid = isPrepaid(formData.payment_status ?? order.payment_status) || giftPaidBySender(order);
    if (!governorateChanged(order, formData) || !inTheShop(order.status) || paid || order.is_return || order.is_replacement) return null;
    return <FeeChoice m={m} />;
}

/** Apart, so the shop's prices and offers are read only once a governorate was changed. */
function FeeChoice({ m }: { m: OrderDetailsView }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { order, formData, setDeliveryFee } = m;
    const { data: shipping } = useStoreShipping();
    const { live, isError } = useLiveOffers({ enabled: !!shipping });
    if (!shipping || (live === undefined && !isError)) return null;

    const basket = { items: formData.items ?? order.items ?? [], discount: Number(formData.discount_amount ?? order.discount_amount) || 0 };
    const city = formData.city ?? order.city;
    const before = Math.round(Number(order.delivery_fee) || 0);
    const next = shopDeliveryFee(shipping, { ...basket, city }, live);
    const samePrice = shopDeliveryFee(shipping, { ...basket, city: order.city }, live) === next;
    const now = Math.round(Number(formData.delivery_fee ?? order.delivery_fee) || 0);
    // The move changes nothing, or the order already carries that fee.
    if (now === before && (samePrice || next === before)) return null;

    const pick = (fee: number, label: string) => (
        <button
            type="button"
            aria-pressed={now === fee}
            onClick={() => setDeliveryFee(fee)}
            className={cn(OW_CHIP_BTN, "h-8 flex-1 rounded-[10px] px-2 tabular-nums max-md:h-12 max-md:rounded-[14px]", now === fee && OW_ON)}
        >
            <bdi dir={dir}>{label}</bdi>
        </button>
    );

    return (
        <div data-fee-choice="" className="rounded-xl border border-[var(--ow-line)] bg-[var(--card-bg)] p-2.5">
            <p dir={dir} className="mb-2 flex items-start gap-1.5 text-left text-[12.5px] leading-snug text-foreground max-md:text-[15px]">
                <Truck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
                {t("orderWindow.fee.changed", { place: city ?? "", fee: formatIQD(next), before: formatIQD(before) })}
            </p>
            <div className="flex gap-2">
                {pick(before, t("orderWindow.fee.keep", { fee: formatIQD(before) }))}
                {pick(next, t("orderWindow.fee.use", { fee: formatIQD(next) }))}
            </div>
        </div>
    );
}
