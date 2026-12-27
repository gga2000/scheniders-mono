"use client";

import { Copy } from "lucide-react";
import { WhatsAppGlyph } from "@/components/orders/auto-send/whatsapp-glyph";
import { BasketChatBubble } from "@/components/orders/create-order/basket-chat-bubble";
import { BasketSteps } from "@/components/orders/create-order/basket-steps";
import { copyBasketLink } from "@/components/orders/create-order/use-basket-chat";
import type { CreateOrderModel, SentBasketCard } from "@/components/orders/create-order/use-create-order-model";
import { DOCK_GOLD, DOCK_QUIET, goldStyle, PhoneDock } from "@/components/mobile/shell/phone-dock";
import { PhoneSheet } from "@/components/mobile/shell/phone-sheet";
import { openWhatsAppChat } from "@/lib/open-whatsapp-chat";
import { cn } from "@/lib/utils";

const TITLE = {
    opened: "phone.newOrder.basketPressSend",
    blocked: "orders.baskets.sent.blocked",
    none: "orders.baskets.sent.link",
} as const satisfies Record<SentBasketCard["chat"], string>;

/** Over the form once its basket is saved: the message as the customer's chat shows it, how far it got, and the one press left. Its X closes the form too: the basket holds the order now. */
export function NewOrderSentBasket({ m }: { m: CreateOrderModel }) {
    const { t, sentBasket: card, handleClose } = m;
    return (
        <PhoneSheet
            open={card !== null}
            onClose={handleClose}
            title={card ? t(TITLE[card.chat]) : ""}
            footer={card && <SentFooter m={m} card={card} />}
            className="max-h-[94dvh]"
            data-testid="phone-sent-basket"
        >
            {card && (
                <>
                    <p className="pb-2 text-[14px] text-[var(--foreground-muted)]">{t("orders.baskets.sent.preview")}</p>
                    <BasketChatBubble basket={card.basket} large />
                    <div className="px-1 pt-3.5"><BasketSteps m={m} basket={card.basket} large /></div>
                </>
            )}
        </PhoneSheet>
    );
}

/** Gold is what is left to do: a new one once the chat is open, else the chat, else the link. */
function SentFooter({ m: { t, resetForm }, card: { basket, chat } }: { m: CreateOrderModel; card: SentBasketCard }) {
    const { phone } = basket;
    const look = (main: boolean) => (main ? { className: cn(DOCK_GOLD, "w-full"), style: goldStyle } : { className: DOCK_QUIET });
    const openChat = phone && (
        <button key="chat" type="button" onClick={() => openWhatsAppChat(phone, basket.message, t)} {...look(chat === "blocked")}>
            <WhatsAppGlyph fill={chat === "blocked" ? "currentColor" : "#25d366"} />
            {t(chat === "blocked" ? "orders.baskets.chat" : "phone.newOrder.basketChat")}
        </button>
    );
    const copy = (
        <button key="copy" type="button" onClick={() => copyBasketLink(basket.url, t)} {...look(chat === "none")}>
            <Copy aria-hidden="true" />
            {t("orders.baskets.copy")}
        </button>
    );
    const another = <button key="new" type="button" onClick={resetForm} {...look(chat === "opened")}>{t("orders.baskets.new")}</button>;
    const [quiet, main] = chat === "opened" ? [[openChat, copy], another] : chat === "blocked" ? [[copy, another], openChat] : [[another], copy];
    return (
        <PhoneDock data-testid="phone-sent-basket-dock">
            <div className="mb-2.5 flex gap-2">{quiet}</div>
            {main}
        </PhoneDock>
    );
}
