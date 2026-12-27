"use client";

import { Copy, X } from "lucide-react";
import { Dialog, DialogDescription, DialogTitle, DialogWindowContent } from "@scheniders/ui/dialog";
import { WhatsAppGlyph } from "@/components/orders/auto-send/whatsapp-glyph";
import { useTextDir } from "@/hooks/use-language";
import { openWhatsAppChat } from "@/lib/open-whatsapp-chat";
import { cn } from "@/lib/utils";
import { OW_BTN, OW_ICON_BTN, OW_OVERLAY, OW_WINDOW_VARS } from "../order-window/ui";
import { BasketChatBubble } from "./basket-chat-bubble";
import { BasketSteps } from "./basket-steps";
import { copyBasketLink } from "./use-basket-chat";
import type { CreateOrderModel, SentBasketCard } from "./use-create-order-model";

const TITLE = {
    opened: "orders.baskets.sent.chat",
    blocked: "orders.baskets.sent.blocked",
    none: "orders.baskets.sent.link",
} as const satisfies Record<SentBasketCard["chat"], string>;

/**
 * Over the New order window once its basket is saved: the message as the
 * customer's chat shows it, and how far it got, which moves by itself while
 * the card is open.
 */
export function CreateOrderSentBasket({ m, card }: { m: CreateOrderModel; card: SentBasketCard }) {
    const { t, language, handleClose, resetForm } = m;
    const { basket, chat } = card;
    const dir = useTextDir();
    const { phone } = basket;

    const day = (options: Intl.DateTimeFormatOptions) =>
        new Date(basket.expiresAt).toLocaleDateString(language === "ar" ? "ar-IQ-u-nu-latn" : "en-GB", { ...options, timeZone: "Asia/Baghdad" });

    const openChat = phone && (
        <button type="button" onClick={() => openWhatsAppChat(phone, basket.message, t)} className={cn(OW_BTN, "h-11 gap-2 rounded-[13px] px-4 text-sm", chat === "blocked" && MAIN)}>
            <WhatsAppGlyph className="h-[17px] w-[17px]" fill={chat === "blocked" ? "currentColor" : "#25d366"} />
            {t(chat === "blocked" ? "orders.baskets.chat" : "orders.baskets.chatAgain")}
        </button>
    );
    const copy = (
        <button type="button" onClick={() => copyBasketLink(basket.url, t)} className={cn(OW_BTN, "h-11 gap-2 rounded-[13px] px-4 text-sm", chat === "none" && MAIN)}>
            <Copy className="h-4 w-4" />
            {t("orders.baskets.copy")}
        </button>
    );
    const another = (
        <button type="button" onClick={resetForm} className={cn(OW_BTN, "h-11 rounded-[13px] px-5 text-sm", chat === "opened" && MAIN)}>
            {t("orders.baskets.new")}
        </button>
    );

    return (
        <Dialog open onOpenChange={handleClose}>
            <DialogWindowContent
                dir={dir}
                data-sent-basket=""
                overlayClassName={OW_OVERLAY}
                className={cn(OW_WINDOW_VARS, "inset-0 m-auto h-fit max-h-[calc(100dvh-32px)] w-[min(760px,calc(100vw-32px))] rounded-[24px] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.5)]")}
            >
                <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--card-border)] px-[22px] py-4">
                    <DialogTitle className="text-[19px] font-extrabold text-foreground">{t(TITLE[chat])}</DialogTitle>
                    <button type="button" onClick={handleClose} className={cn(OW_ICON_BTN, "border-transparent bg-[var(--ow-soft)]")} aria-label={t("common.close")} title={t("common.close")}>
                        <X className="h-4 w-4" />
                    </button>
                </header>

                <div className="flex min-h-0 gap-[26px] overflow-y-auto p-[22px]">
                    <div className="w-[350px] shrink-0">
                        <p className="mb-2 text-[12.5px] text-muted">{t("orders.baskets.sent.preview")}</p>
                        <BasketChatBubble basket={basket} />
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col">
                        <DialogDescription className="mb-3 text-[12.5px] text-muted">{t("orders.baskets.sent.track")}</DialogDescription>
                        <BasketSteps m={m} basket={basket} />
                        <p className="mt-auto rounded-xl bg-[var(--ow-body)] px-3 py-2.5 text-[13px] text-muted-foreground">
                            {t("orders.baskets.sent.until", { day: `${day({ weekday: "long" })} ${day({ day: "numeric", month: "long" })}` })}
                        </p>
                    </div>
                </div>

                <footer className="flex shrink-0 items-center gap-2.5 border-t border-[var(--card-border)] bg-[var(--ow-tint)] px-[22px] py-3.5">
                    {chat === "opened" ? <>{another}{copy}{openChat}</> : chat === "blocked" ? <>{openChat}{copy}{another}</> : <>{copy}{another}</>}
                </footer>
            </DialogWindowContent>
        </Dialog>
    );
}

/** The one press the card asks for. */
const MAIN = "border-transparent bg-[var(--button-success)] font-bold text-white hover:bg-[var(--button-success-hover)]";
