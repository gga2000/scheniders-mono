"use client";

import { Loader2 } from "lucide-react";
import { WhatsAppGlyph } from "@/components/orders/auto-send/whatsapp-glyph";
import { useBasketChat } from "@/components/orders/create-order/use-basket-chat";
import type { CreateOrderModel } from "@/components/orders/create-order/use-create-order-model";
import { DOCK_GOLD, DOCK_QUIET, goldStyle } from "@/components/mobile/shell/phone-dock";
import { cn } from "@/lib/utils";

/** «دزها سلة للزبون» over the create button, for a customer who writes the address and orders it alone. `anyway`: the gold answer once the stock warning was read. */
export function NewOrderBasketButton({ m, anyway = false }: { m: CreateOrderModel; anyway?: boolean }) {
    const { t, busy, sendingBasket, limitBlocked, sendAsBasket, viewOrder } = m;
    const { send } = useBasketChat(viewOrder, "when-ready");
    return (
        <button
            type="button"
            onClick={() => void sendAsBasket(send)}
            disabled={busy || Boolean(limitBlocked)}
            aria-busy={sendingBasket}
            data-testid="phone-order-basket"
            className={anyway ? cn(DOCK_GOLD, "w-full") : cn(DOCK_QUIET, "mb-2.5 w-full text-[17px]")}
            style={anyway ? goldStyle : undefined}
        >
            {sendingBasket ? <Loader2 className="animate-spin" aria-hidden="true" /> : <WhatsAppGlyph fill={anyway ? "currentColor" : "#25d366"} />}
            {t(sendingBasket ? "orders.baskets.preparing" : anyway ? "phone.newOrder.basketAnyway" : "orders.baskets.send")}
        </button>
    );
}
