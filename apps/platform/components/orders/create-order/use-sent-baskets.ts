"use client";

import { useState } from "react";
import { useBasketDraft, useBasketLinks } from "@/hooks/use-basket-links";
import { useClock } from "@/hooks/use-quiet-moment";
import { toast } from "@/hooks/use-toast";
import { openWhatsAppChat } from "@/lib/open-whatsapp-chat";
import { reportOrderError } from "@/lib/order-telemetry";
import { basketAgo, basketState, type BasketRow } from "@/lib/orders/basket-list";
import { formatPhoneGrouped } from "@/lib/order-utils";
import { copyBasketLink, useBasketChat, type ChatOpens } from "./use-basket-chat";
import type { CreateOrderModel } from "./use-create-order-model";

const minuteNow = () => Math.floor(Date.now() / 60_000);

/** The «السلال» list of a New order form, and how many still wait for their customer. `watching`: the list is on the screen. */
export function useSentBaskets({ t, canSaveDraft }: CreateOrderModel, watching: boolean) {
    const now = useClock(minuteNow) * 60_000;
    const { data: rows = [], isError, refetch } = useBasketLinks({ enabled: canSaveDraft, watching });
    const waiting = rows.filter((row) => ["sent", "opened"].includes(basketState(row, now))).length;
    return { rows, waiting, waitingText: t("orders.baskets.waiting", { count: waiting }), now, isError, refetch };
}

/** One basket of the list: what it says and what a press does. `onLeave` puts the list away. */
export function useBasketRow(m: CreateOrderModel, row: BasketRow, now: number, onLeave: () => void, opens?: ChatOpens) {
    const { t } = m;
    const readDraft = useBasketDraft();
    const chat = useBasketChat(m.viewOrder, opens);
    const [opening, setOpening] = useState(false);
    const state = basketState(row, now);
    const phone = row.phone ? formatPhoneGrouped(row.phone) || row.phone : null;
    const orderId = row.order_id;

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

    return {
        state,
        photos: [...new Set(row.lines.map((line) => line.image_url).filter((url) => url !== null))].slice(0, 3),
        name: row.customer_name || phone || t("orders.baskets.noName"),
        items: row.lines.map((line) => line.name).join("، "),
        ago: row.last_opened_at ? { ago: basketAgo(row.last_opened_at, now, t) } : undefined,
        busy: chat.pending || opening || m.busy,
        /** Its chat or its form is on the way. */
        working: chat.pending || opening,
        orderId,
        press: state === "ordered" ? (orderId ? () => m.viewOrder(orderId) : null) : () => void open(),
        sendAgain: () => void sendAgain(),
    };
}
