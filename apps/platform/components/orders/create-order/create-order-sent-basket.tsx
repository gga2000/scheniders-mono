"use client";

import { useState } from "react";
import Image from "next/image";
import { Check, Copy, X } from "lucide-react";
import { Dialog, DialogDescription, DialogTitle, DialogWindowContent } from "@scheniders/ui/dialog";
import { WhatsAppGlyph } from "@/components/orders/auto-send/whatsapp-glyph";
import { useBasketLinks } from "@/hooks/use-basket-links";
import { useClock } from "@/hooks/use-quiet-moment";
import { useTextDir } from "@/hooks/use-language";
import { openWhatsAppChat } from "@/lib/open-whatsapp-chat";
import { basketAgo, type SentBasket } from "@/lib/orders/basket-list";
import { cn } from "@/lib/utils";
import { OW_BTN, OW_ICON_BTN, OW_OVERLAY, OW_WINDOW_VARS } from "../order-window/ui";
import { copyBasketLink } from "./use-basket-chat";
import type { CreateOrderModel, SentBasketCard } from "./use-create-order-model";

const TITLE = {
    opened: "orders.baskets.sent.chat",
    blocked: "orders.baskets.sent.blocked",
    none: "orders.baskets.sent.link",
} as const satisfies Record<SentBasketCard["chat"], string>;

const minuteNow = () => Math.floor(Date.now() / 60_000);

/** The store's page counts who opened it; the team looking at it is not the customer (apps/storefront/lib/quiet-view.ts). */
const quietly = (url: string) => `${url}?sb_quiet=1`;

/**
 * Over the New order window once its basket is saved: the message as the
 * customer's chat shows it, and how far it got, which moves by itself while
 * the card is open.
 */
export function CreateOrderSentBasket({ m, card }: { m: CreateOrderModel; card: SentBasketCard }) {
    const { t, language, handleClose, resetForm } = m;
    const { basket, chat } = card;
    const dir = useTextDir();
    const now = useClock(minuteNow) * 60_000;
    const { data: rows } = useBasketLinks({ enabled: true, watching: true });
    const row = rows?.find((r) => r.id === basket.id);
    // Opened since this send, not since an earlier one of the same basket.
    const openedAt = row?.last_opened_at && Date.parse(row.last_opened_at) > Date.parse(row.sent_at) ? row.last_opened_at : null;
    const orderId = row?.order_id;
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
                        <ChatBubble basket={basket} />
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col">
                        <DialogDescription className="mb-3 text-[12.5px] text-muted">{t("orders.baskets.sent.track")}</DialogDescription>
                        <ol className="flex flex-col">
                            <Step done title={t("orders.baskets.step.saved")}>
                                {basket.customerName ? t("orders.baskets.step.savedFor", { name: basket.customerName }) : t("orders.baskets.step.savedNow")}
                            </Step>
                            <Step done={openedAt !== null} title={t("orders.baskets.step.opened")}>
                                {openedAt ? basketAgo(openedAt, now, t) : t("orders.baskets.step.openedLater")}
                            </Step>
                            <Step done={!!row?.ordered_at} title={t("orders.baskets.step.ordered")} last>
                                {orderId ? (
                                    <button type="button" onClick={() => m.viewOrder(orderId)} className="font-bold text-green-700 underline underline-offset-4 dark:text-green-400">
                                        {t("orders.baskets.viewOrder")}
                                    </button>
                                ) : t("orders.baskets.step.orderedLater")}
                            </Step>
                        </ol>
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

/** The message in the customer's chat: the link's picture and words, then the team's. WhatsApp's own colours, in both themes. */
function ChatBubble({ basket }: { basket: SentBasket }) {
    const [words] = basket.message.split(basket.url);
    const [noPicture, setNoPicture] = useState(false);
    return (
        <div className="rounded-[18px] bg-[#efeae2] p-3.5 dark:bg-[#0b141a]">
            <div className="rounded-[14px] bg-[#d9fdd3] p-1.5 pb-2 text-[#111b21] dark:bg-[#005c4b] dark:text-[#e9edef]">
                <div className="overflow-hidden rounded-[10px] bg-[#c9f0c2] dark:bg-[#025144]">
                    {!noPicture && <Image src={basket.picture} alt="" width={1200} height={630} unoptimized onError={() => setNoPicture(true)} className="aspect-[1200/630] w-full bg-black/5 object-cover" />}
                    <p dir="auto" className="px-[11px] pt-2 text-sm font-bold">{basket.title}</p>
                    <p dir="auto" className="px-[11px] pb-2.5 text-[12.5px] text-[#5d6b63] dark:text-[#e9edef]/70">{basket.line}</p>
                </div>
                <p dir="auto" className="px-1.5 pt-1.5 text-[13.5px] leading-normal">{words}</p>
                <a href={quietly(basket.url)} target="_blank" rel="noreferrer" dir="ltr" className="block truncate px-1.5 text-end text-[12.5px] text-[#027eb5] hover:underline dark:text-[#53bdeb]">
                    {basket.url}
                </a>
            </div>
        </div>
    );
}

function Step({ done, title, last = false, children }: { done: boolean; title: string; last?: boolean; children: React.ReactNode }) {
    return (
        <li className="flex gap-3">
            <span aria-hidden="true" className="flex flex-col items-center">
                <span className={cn("flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full transition-colors duration-300", done ? "bg-[var(--button-success)] text-white" : "border-2 border-[var(--ow-line)]")}>
                    {done && <Check className="h-3.5 w-3.5" strokeWidth={3.5} />}
                </span>
                {!last && <span className={cn("min-h-[26px] w-0.5 flex-1 transition-colors duration-300", done ? "bg-[#bfe9cd] dark:bg-green-500/40" : "bg-[var(--card-border)]")} />}
            </span>
            <span className={cn("pt-px", !last && "pb-3")}>
                <span className={cn("block text-[15px] font-bold", done ? "text-foreground" : "text-muted")}>{title}</span>
                <span className="block text-[12.5px] text-muted">{children}</span>
            </span>
        </li>
    );
}
