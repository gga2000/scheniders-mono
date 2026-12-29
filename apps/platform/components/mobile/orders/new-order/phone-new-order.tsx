"use client";

import { useState } from "react";
import { BottomSheetContent, DialogDescription } from "@scheniders/ui/dialog";
import { balooArabic, balooDigits } from "@/app/fonts/baloo";
import { FillLight } from "@/components/orders/create-order/fill-effect";
import type { CreateOrderModel } from "@/components/orders/create-order/use-create-order-model";
import type { CreateOrderMoney } from "@/components/orders/create-order/use-create-order-money";
import { PHONE_LOOK } from "@/components/mobile/shell/phone-look";
import { useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { NewOrderCustomer } from "./new-order-customer";
import { NewOrderDock } from "./new-order-dock";
import { NewOrderExtras } from "./new-order-extras";
import { NewOrderFill } from "./new-order-fill";
import { NewOrderHead } from "./new-order-head";
import { NewOrderMoney } from "./new-order-money";
import { NewOrderNotices } from "./new-order-notices";
import { NewOrderProducts } from "./new-order-products";
import { NewOrderSentBasket } from "./new-order-sent-basket";
import { NewOrderTake } from "./new-order-take";

/** How far the page scrolls before the two big buttons on the ink are gone, and the mic moves into the head. */
const FILL_GONE = 64;

/**
 * A new order on a phone, in the three layers of an open one: what it is on
 * ink at the top, the order on white, and at the bottom the total beside the
 * one gold button. Products come first because the chat with the customer
 * does; the customer, the money and the rare fields follow.
 */
export function PhoneNewOrder({ m, money }: { m: CreateOrderModel; money: CreateOrderMoney }) {
    const { t, handleClose, orderType, autoFill } = m;
    const dir = useTextDir();
    const [scrolled, setScrolled] = useState(false);
    const isTake = orderType === "take";

    return (
        <BottomSheetContent
            flush
            onClose={handleClose}
            data-testid="phone-new-order-sheet"
            className={cn(balooArabic.variable, balooDigits.variable, "h-[94dvh] max-h-[94dvh] overflow-hidden border-0")}
            style={{ background: PHONE_LOOK.ink }}
        >
            <DialogDescription className="sr-only">{t("orders.create.subtitle")}</DialogDescription>
            <NewOrderHead m={m} scrolled={scrolled} />
            <div dir={dir} onScroll={(event) => setScrolled(event.currentTarget.scrollTop > FILL_GONE)} className="relative flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
                <FillLight fill={autoFill} />
                {!isTake && <NewOrderFill m={m} />}
                <div className="flex-1 rounded-t-[28px] bg-[var(--card-bg)] pb-14 text-foreground">
                    <NewOrderNotices m={m} />
                    <NewOrderProducts m={m} money={money} />
                    {isTake ? <NewOrderTake m={m} /> : (
                        <>
                            <NewOrderCustomer m={m} />
                            <NewOrderMoney m={m} money={money} />
                        </>
                    )}
                    <NewOrderExtras m={m} />
                </div>
            </div>
            <NewOrderDock m={m} money={money} />
            <NewOrderSentBasket m={m} />
        </BottomSheetContent>
    );
}
