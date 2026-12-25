"use client";

import { useState } from "react";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { Popover, PopoverContent, PopoverTrigger } from "@scheniders/ui/popover";
import { useBasketDraft, useBasketLinks } from "@/hooks/use-basket-links";
import { useClock } from "@/hooks/use-quiet-moment";
import { useTextDir } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { openWhatsAppChat } from "@/lib/open-whatsapp-chat";
import { reportOrderError } from "@/lib/order-telemetry";
import { basketAgo, basketState, type BasketRow, type BasketState } from "@/lib/orders/basket-list";
import { formatPhoneGrouped } from "@/lib/order-utils";
import { cn, formatIQD } from "@/lib/utils";
import { OW_CHIP_BTN } from "../order-window/ui";
import { copyBasketLink, useBasketChat } from "./use-basket-chat";
import type { CreateOrderModel } from "./use-create-order-model";

const minuteNow = () => Math.floor(Date.now() / 60_000);

/**
 * «السلال» in the New order header: the baskets the team sent, newest first,
 * with how far each got and the one thing to do next. The number is the
 * baskets still waiting for their customer. Shown once the shop sent one.
 */
export function CreateOrderBasketsMenu({ m }: { m: CreateOrderModel }) {
    const { t, canSaveDraft } = m;
    const [open, setOpen] = useState(false);
    const dir = useTextDir();
    const now = useClock(minuteNow) * 60_000;
    const { data: rows = [], isError, refetch } = useBasketLinks({ enabled: canSaveDraft, watching: open });
    if (!canSaveDraft || (rows.length === 0 && !open)) return null;

    const waiting = rows.filter((row) => ["sent", "opened"].includes(basketState(row, now))).length;
    const waitingText = t("orders.baskets.waiting", { count: waiting });
    return (
        <Popover open={open} onOpenChange={(next) => { setOpen(next); if (next) void refetch(); }}>
            <PopoverTrigger asChild>
                <button
                    type="button"
                    data-baskets-menu=""
                    title={waitingText}
                    aria-label={`${t("orders.baskets.button")}. ${waitingText}`}
                    className="inline-flex h-[34px] shrink-0 items-center gap-[7px] rounded-[9px] border border-[#bfe9cd] bg-[#eefbf2] px-2.5 text-[12.5px] font-bold text-[#14532d] transition-colors hover:bg-[#dff6e7] dark:border-green-500/30 dark:bg-green-500/10 dark:text-green-300"
                >
                    {t("orders.baskets.button")}
                    {waiting > 0 && (
                        <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--button-success)] px-[5px] text-[11px] tabular-nums text-white">{waiting}</span>
                    )}
                </button>
            </PopoverTrigger>
            <PopoverContent dir={dir} align="end" sideOffset={10} collisionPadding={16} className="w-[560px] max-w-[92vw] rounded-[20px] border-[var(--card-border)] bg-[var(--card-bg)] p-2 shadow-[0_24px_70px_rgba(0,0,0,0.28)]">
                <div className="flex items-baseline justify-between gap-3 px-2.5 pb-3 pt-2">
                    <span className="text-base font-extrabold text-foreground">{t("orders.baskets.title")}</span>
                    <span className="text-[12.5px] text-muted">{t("orders.baskets.hint")}</span>
                </div>
                {isError ? (
                    <p className="border-t border-[var(--card-border)] px-2.5 py-4 text-[13px] text-red-600 dark:text-red-400">{t("orders.baskets.loadFailed")}</p>
                ) : rows.length === 0 ? (
                    <p className="border-t border-[var(--card-border)] px-2.5 py-4 text-[13px] text-muted">{t("orders.baskets.empty")}</p>
                ) : (
                    <ul className="max-h-[min(60vh,520px)] overflow-y-auto">
                        {rows.map((row) => <BasketItem key={row.id} m={m} row={row} now={now} onLeave={() => setOpen(false)} />)}
                    </ul>
                )}
            </PopoverContent>
        </Popover>
    );
}

const CHIP: Record<BasketState, string> = {
    opened: "bg-[#e5f0ff] text-[#1d4ed8] dark:bg-blue-500/15 dark:text-blue-300",
    ordered: "bg-[#e3f8ea] text-[#15803d] dark:bg-green-500/15 dark:text-green-300",
    sent: "bg-[var(--ow-soft,var(--background-soft))] text-muted-foreground",
    ended: "bg-[var(--ow-soft,var(--background-soft))] text-muted",
};

function BasketItem({ m, row, now, onLeave }: { m: CreateOrderModel; row: BasketRow; now: number; onLeave: () => void }) {
    const { t } = m;
    const readDraft = useBasketDraft();
    const chat = useBasketChat(m.viewOrder);
    const [opening, setOpening] = useState(false);
    const busy = chat.pending || opening || m.busy;
    const state = basketState(row, now);
    const photos = [...new Set(row.lines.map((line) => line.image_url).filter((url) => url !== null))].slice(0, 3);
    const phone = row.phone ? formatPhoneGrouped(row.phone) || row.phone : null;

    /** The basket in the form, to change it or make it an order here. */
    const open = async () => {
        setOpening(true);
        try {
            if (await m.openBasket(row.id, await readDraft(row.id))) onLeave();
        } catch (err) {
            reportOrderError(err, { operation: "basket-link-open" });
            toast.warning(t("orders.baskets.openFailed"));
        } finally {
            setOpening(false);
        }
    };

    /** «ذكّره» and «جددها»: the same link once more, for three more days. */
    const sendAgain = async () => {
        const card = await chat.renew(row);
        if (!card || card.chat === "opened") return;
        if (row.phone && card.chat === "blocked") openWhatsAppChat(row.phone, card.basket.message, t);
        else copyBasketLink(card.basket.url, t);
    };

    const orderId = row.order_id;
    const press = state === "ordered" ? (orderId ? () => m.viewOrder(orderId) : null) : () => void open();
    return (
        <li className="flex items-center gap-3 border-t border-[var(--card-border)] px-2.5 py-[11px]">
            <button
                type="button"
                onClick={press ?? undefined}
                disabled={busy || press === null}
                title={state === "ordered" ? undefined : t("orders.baskets.edit")}
                className="-my-1 flex min-w-0 flex-1 items-center gap-3 rounded-xl py-1 text-start transition-colors enabled:hover:bg-[var(--background-soft)]"
            >
                <span className="flex shrink-0">
                    {photos.map((url, i) => (
                        <ThumbImg key={url} size={42} src={url} alt="" loading="lazy" decoding="async" className={cn("h-[42px] w-[42px] rounded-[11px] border-2 border-[var(--card-bg)] object-cover", i > 0 && "-ms-3.5")} />
                    ))}
                </span>
                <span className="min-w-0 flex-1">
                    <bdi className="block truncate text-[14.5px] font-bold text-foreground">{row.customer_name || phone || t("orders.baskets.noName")}</bdi>
                    <bdi className="block truncate text-[12.5px] text-muted">{row.lines.map((line) => line.name).join("، ")}</bdi>
                </span>
                <bdi className="shrink-0 text-[14.5px] font-bold tabular-nums text-foreground">{formatIQD(row.total)}</bdi>
            </button>
            <span className="flex w-[196px] shrink-0 items-center justify-end gap-2">
                <span className={cn("whitespace-nowrap rounded-full px-[11px] py-1 text-[12.5px] font-bold", CHIP[state])}>
                    {t(`orders.baskets.state.${state}`, row.last_opened_at ? { ago: basketAgo(row.last_opened_at, now, t) } : undefined)}
                </span>
                {state === "ordered" && orderId && (
                    <button type="button" onClick={() => m.viewOrder(orderId)} className={ACTION}>{t("orders.baskets.viewOrder")}</button>
                )}
                {(state === "opened" || state === "ended") && (
                    <button type="button" onClick={() => void sendAgain()} disabled={busy} title={t(state === "opened" ? "orders.baskets.remindTip" : "orders.baskets.renewTip")} className={ACTION}>
                        {t(state === "opened" ? "orders.baskets.remind" : "orders.baskets.renew")}
                    </button>
                )}
            </span>
        </li>
    );
}

const ACTION = cn(OW_CHIP_BTN, "h-8 rounded-[10px] border-[var(--card-border)] px-[11px] text-[12.5px] font-bold");
