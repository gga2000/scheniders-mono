"use client";

import { useBasketLink, type BasketAnswer, type BasketRefusal } from "@/hooks/use-basket-links";
import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { reportOrderError } from "@/lib/order-telemetry";
import type { CreateOrderDraft } from "@/lib/orders/create-order-draft";
import { generateWhatsAppLink } from "@/lib/utils";
import type { SentBasketCard } from "./use-create-order-model";

const REFUSED: Record<BasketRefusal, string> = {
    ordered: "orders.baskets.orderedBefore",
    gone: "orders.baskets.gone",
    invalid: "orders.baskets.notSold",
    too_many: "orders.baskets.tooMany",
    TENANT_PAUSED: "orders.baskets.paused",
};

/** The customer's chat, opened inside the click (later the browser blocks it) and given its message once the link is ready. */
function openWaitingTab(waiting: string) {
    const tab = window.open("", "_blank");
    if (tab) {
        tab.document.title = waiting;
        const line = tab.document.createElement("p");
        line.textContent = waiting;
        line.style.cssText = "margin:20vh auto;text-align:center;font:600 18px system-ui;color:#1e1e1e";
        tab.document.body.append(line);
    }
    return {
        /** Whether the chat took the message. */
        write(phone: string, message: string): boolean {
            if (!tab || tab.closed) return false;
            tab.location.replace(generateWhatsAppLink(phone, message));
            return true;
        },
        close: () => tab?.close(),
    };
}

/** Copies a basket's link. A browser that refuses gets a button: it accepts a press. */
export function copyBasketLink(url: string, t: (key: string) => string): void {
    navigator.clipboard.writeText(url).then(
        () => toast.success(t("orders.baskets.copied")),
        () => toast.warning(t("orders.baskets.copyFailed"), { action: { label: t("orders.baskets.copy"), onClick: () => copyBasketLink(url, t) } }),
    );
}

/**
 * How the chat opens. A computer opens its tab inside the click and fills it
 * later. A phone would leave Fermi for that empty tab and come back to it
 * from WhatsApp, so there the chat opens once the link is ready; a phone that
 * no longer allows it by then shows the button that opens it ("blocked").
 */
export type ChatOpens = "tab-first" | "when-ready";

/**
 * A basket and the chat it goes to: «دزها سلة للزبون», and in the «السلال»
 * list «ذكّره» and «جددها». Fermi sends nothing itself; the chat opens with
 * the message written and the person presses send. `viewOrder` opens the order
 * a refused basket already became.
 */
export function useBasketChat(viewOrder: (id: string) => void, opens: ChatOpens = "tab-first") {
    const { t } = useLanguage();
    const { mutateAsync, isPending } = useBasketLink();

    /** Says why there is no link. */
    const refuse = ({ reason, order }: Extract<BasketAnswer, { ok: false }>) => {
        toast.warning(t(REFUSED[reason]), order ? { action: { label: t("orders.baskets.viewOrder"), onClick: () => viewOrder(order.id) } } : undefined);
    };

    const ask = async (body: Parameters<typeof mutateAsync>[0], hasPhone: boolean): Promise<SentBasketCard | null> => {
        const tab = hasPhone && opens === "tab-first" ? openWaitingTab(t("orders.baskets.preparing")) : null;
        try {
            const answer = await mutateAsync(body);
            if (!answer.ok) {
                tab?.close();
                refuse(answer);
                return null;
            }
            const { basket } = answer;
            if (!hasPhone || !basket.phone) return { basket, chat: "none" };
            const opened = tab ? tab.write(basket.phone, basket.message) : window.open(generateWhatsAppLink(basket.phone, basket.message), "_blank") !== null;
            return { basket, chat: opened ? "opened" : "blocked" };
        } catch (err) {
            tab?.close();
            reportOrderError(err, { operation: `basket-link-${body.action}` });
            toast.error(t("orders.baskets.failed"), t("orders.baskets.failedHint"));
            return null;
        }
    };

    return {
        pending: isPending,
        send: (id: string, draft: CreateOrderDraft, credit: number) => ask({ action: "send", id, draft, credit }, draft.form.phone.trim() !== ""),
        renew: (row: { id: string; phone: string | null }) => ask({ action: "renew", id: row.id }, row.phone !== null),
    };
}
