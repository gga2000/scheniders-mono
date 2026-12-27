"use client";

import { WhatsAppGlyph } from "@/components/orders/auto-send/whatsapp-glyph";
import { cn } from "@/lib/utils";
import { OW_BTN } from "../order-window/ui";
import { useBasketChat } from "./use-basket-chat";
import type { CreateOrderModel } from "./use-create-order-model";

/** «دزها سلة للزبون» at the foot of a delivery order, for a customer who writes the address and orders it alone. */
export function CreateOrderBasketButton({ m }: { m: CreateOrderModel }) {
    const { t, busy, sendingBasket, limitBlocked, sendAsBasket, viewOrder } = m;
    const { send } = useBasketChat(viewOrder);
    return (
        <button
            type="button"
            onClick={() => void sendAsBasket(send)}
            disabled={busy || !!limitBlocked}
            title={t("orders.baskets.sendTip")}
            className={cn(OW_BTN, "h-11 gap-2 rounded-[13px] border-[#9fe3bb] px-[18px] text-sm text-[#14532d] hover:bg-[#eefbf2] dark:border-green-500/40 dark:text-green-300 dark:hover:bg-green-500/10")}
        >
            {sendingBasket
                ? <span className="h-[18px] w-[18px] animate-spin rounded-full border-2 border-[#25d366]/30 border-t-[#25d366]" />
                : <WhatsAppGlyph className="h-[18px] w-[18px]" fill="#25d366" />}
            {t("orders.baskets.send")}
        </button>
    );
}
