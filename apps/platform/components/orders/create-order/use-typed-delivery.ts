"use client";

import { useState } from "react";
import { useAddsDelivery } from "@/hooks/use-adds-delivery";
import { useLiveOffers } from "@/hooks/use-live-offers";
import { useStoreShipping } from "@/hooks/use-store-shipping";
import type { CreateOrderDraft } from "@/lib/orders/create-order-draft";
import { shopDeliveryFee, type TypedBasket } from "@/lib/orders/shop-delivery-fee";

/** The delivery fields of a draft. */
type DraftDelivery = Pick<CreateOrderDraft, "deliveryFee" | "deliveryFeeTyped" | "includeDeliveryFee" | "deliveryPicked">;

interface TypedOrder extends TypedBasket {
    /** The form is on screen. It sits closed on every orders page, where the shop's offers are not worth reading. */
    open: boolean;
    orderType: CreateOrderDraft["orderType"];
    /** The rest of an order whose customer pays the delivery there: it starts without. */
    paidElsewhere: boolean;
}

/**
 * The delivery the customer pays on an order being typed. It follows the shop
 * until the merchant says otherwise: on from the start where the shop set a
 * delivery price (Ali, 25 Dec), at what its own store would charge the same
 * basket, unless the shop switched that off for all its orders. The switch
 * pressed by hand and an amount typed by hand stay as the merchant left them.
 */
export function useTypedDelivery({ open, orderType, paidElsewhere, ...basket }: TypedOrder) {
    const { data: shipping } = useStoreShipping();
    const shop = useAddsDelivery();
    const { live } = useLiveOffers({ enabled: open && !!shipping });
    const [typedFee, setTypedFee] = useState<number | null>(null);
    /** The switch as the merchant pressed it; null while it follows the shop. */
    const [picked, setPicked] = useState<boolean | null>(null);

    const shopFee = shopDeliveryFee(shipping, basket, live);
    const deliveryFee = typedFee ?? shopFee;
    const startsOn = !!shipping && shop.known && shop.adds && !paidElsewhere && shopFee > 0;
    const includeDeliveryFee = orderType === "delivery" && (picked ?? startsOn);

    return {
        shopFee,
        deliveryFee,
        includeDeliveryFee,
        /** What this order carries. */
        actualDeliveryFee: includeDeliveryFee ? deliveryFee : 0,
        /** Whether the shop adds delivery to typed orders by itself; false once it switched that off for all of them. */
        shopAdds: shop.adds,
        /** Delivery the shop adds by itself was taken off this order, and whoever is typing may stop it for all of them. */
        canStopForAll: shop.canChange && startsOn && picked === false && orderType === "delivery",
        setShopAdds: shop.setAdds,
        setIncludeDeliveryFee: setPicked,
        /** An amount typed is an amount charged, whatever the shop's price does next. */
        setDeliveryFee: (fee: number) => {
            setTypedFee(fee);
            setPicked(true);
        },
        /** Back to the shop's own rule. */
        followShop: () => setPicked(null),
        reset: () => {
            setTypedFee(null);
            setPicked(null);
        },
        draft: { deliveryFee, deliveryFeeTyped: typedFee !== null, includeDeliveryFee, deliveryPicked: picked !== null } satisfies DraftDelivery,
        restore: (draft: DraftDelivery) => {
            const said = saidDelivery(draft);
            setTypedFee(said.deliveryFeeTyped ? draft.deliveryFee : null);
            setPicked(said.deliveryPicked ? draft.includeDeliveryFee : null);
        },
    };
}

/**
 * What a draft says about its delivery. One from before the fee followed the
 * shop's price says nothing about whose fee it is: a fee that was on is the
 * merchant's. One from before the switch followed the shop keeps the switch
 * as it was, so its total is the one the merchant left.
 */
export function saidDelivery(draft: DraftDelivery): { deliveryFeeTyped: boolean; deliveryPicked: boolean } {
    return { deliveryFeeTyped: draft.deliveryFeeTyped ?? draft.includeDeliveryFee, deliveryPicked: draft.deliveryPicked ?? true };
}
