"use client";

import { useState } from "react";
import { ArrowLeftRight, Ban, CalendarClock, Check, MessageCircle, MessageSquareWarning, Truck, X } from "lucide-react";
import type { ShopperRequestKind } from "@scheniders/shared/order-page";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useOrderPageUrl } from "@/hooks/use-order-page-url";
import { usePermission } from "@/hooks/use-permission";
import { usePrimeTicketWrite } from "@/hooks/use-prime-tickets";
import { useAnswerShopperRequest, type ShopperRequestRow } from "@/hooks/use-shopper-requests";
import { toast } from "@/hooks/use-toast";
import { formatOrderNamedDateTime } from "@/lib/order-format-utils";
import { openWhatsAppChat } from "@/lib/open-whatsapp-chat";
import { shopperRequestText } from "@/lib/orders/shopper-request-text";
import { PERMISSIONS } from "@/lib/permissions";
import { PRIME_TICKET_SUBJECT } from "@/lib/prime/ticket-drafts";
import { cn, formatIQDChange } from "@/lib/utils";
import type { Order } from "@/types/order";
import { ReplaceEntry } from "./replace-entry";
import { OW_BTN } from "./order-window/ui";

const ICON: Record<ShopperRequestKind, typeof Check> = {
    not_home: CalendarClock,
    exchange: ArrowLeftRight,
    problem: MessageSquareWarning,
    cancel: Ban,
};

/** One request: what the shopper asked, and the one press that settles it. */
export function ShopperRequestItem({ order, request, onCancel }: { order: Order; request: ShopperRequestRow; onCancel?: () => void }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const { can } = usePermission();
    const answer = useAnswerShopperRequest(order.id);
    const writeTicket = usePrimeTicketWrite();
    const pageUrl = useOrderPageUrl();
    const [reply, setReply] = useState("");
    const [busy, setBusy] = useState(false);

    const open = request.status === "open";
    const mayAnswer = open && can(PERMISSIONS.EDIT_ORDERS);
    const Icon = ICON[request.kind];
    const text = shopperRequestText(request, t, language);

    const settle = async (done: boolean, resultOrderId?: string) => {
        setBusy(true);
        try {
            const first = await answer(request.id, { done, reply: reply.trim(), resultOrderId });
            if (first) toast.success(t("orders.shopperRequest.answered"));
            else toast.warning(t("orders.shopperRequest.already"));
        } catch {
            toast.error(t("orders.shopperRequest.failed"));
        }
        setBusy(false);
    };
    /** The answer in the shopper's own WhatsApp, with their page under it. */
    const tellShopper = async () => {
        setBusy(true);
        const url = await pageUrl(order.id);
        setBusy(false);
        if (!url) {
            toast.error(t("orders.pageLink.failed"));
            return;
        }
        const said = request.reply || t(`orders.shopperRequest.waAnswer.${request.kind === "problem" ? "solved" : request.status}`);
        openWhatsAppChat(order.phone, t("orders.shopperRequest.waMessage", { order: order.order_id, answer: said, url }), t);
    };
    const tellPrime = async () => {
        setBusy(true);
        try {
            const sent = await writeTicket({
                action: "open",
                orderId: order.id,
                subjectCode: PRIME_TICKET_SUBJECT.changeStatus,
                message: t("orders.shopperRequest.primeMessage", { order: order.order_id, text }),
            });
            if (sent.success) {
                await settle(true);
                return;
            }
            toast.error(t("orders.shopperRequest.primeFailed"));
        } catch {
            toast.error(t("orders.shopperRequest.primeFailed"));
        }
        setBusy(false);
    };

    return (
        <section
            data-shopper-request={request.kind}
            className={cn(
                "rounded-[18px] border px-4 py-3",
                open ? "border-rose-200 bg-rose-50/70 dark:border-rose-400/30 dark:bg-rose-400/10" : "border-[var(--card-border)] bg-[var(--card-bg)]",
            )}
        >
            <div className="flex items-center gap-2 text-sm font-bold text-foreground">
                <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
                <bdi>{t(`orders.shopperRequest.title.${request.kind}`)}</bdi>
                {!open && (
                    <span className="rounded-full bg-[var(--background)] px-2 py-0.5 text-[11px] font-semibold text-muted">
                        {t(request.kind === "problem" ? "orders.shopperRequest.solved" : `orders.shopperRequest.status.${request.status}`)}
                    </span>
                )}
                <bdi dir={dir} className="ml-auto text-xs font-normal tabular-nums text-muted">{formatOrderNamedDateTime(request.created_at, language)}</bdi>
            </div>
            <p dir="auto" className="mt-1 text-left text-[13.5px] leading-relaxed text-foreground">
                {text}
                {request.kind === "exchange" && request.details.want.price !== request.details.back.price && (
                    <> <bdi className="font-semibold tabular-nums">{formatIQDChange(request.details.want.price - request.details.back.price)}</bdi></>
                )}
            </p>
            {request.reply && <p dir="auto" className="mt-1 text-left text-xs text-muted">{t("orders.shopperRequest.youSaid", { reply: request.reply })}</p>}
            {!open && order.phone && can(PERMISSIONS.EDIT_ORDERS) && (
                <button type="button" disabled={busy} onClick={() => void tellShopper()} className={cn(OW_BTN, "mt-2")}>
                    <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    {t("orders.shopperRequest.waSend")}
                </button>
            )}
            {mayAnswer && (
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <input
                        value={reply}
                        onChange={(e) => setReply(e.target.value)}
                        maxLength={300}
                        dir="auto"
                        placeholder={t("orders.shopperRequest.reply")}
                        aria-label={t("orders.shopperRequest.reply")}
                        className="h-9 min-w-[180px] flex-1 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3 text-left text-[13px] text-foreground focus:outline-none focus:ring-2 focus:ring-[var(--card-border)]"
                    />
                    {request.kind === "exchange" ? (
                        <ReplaceEntry
                            order={order}
                            label={t("orders.shopperRequest.makeExchange")}
                            wanted={{ back: request.details.back, want: request.details.want }}
                            onCreated={(id) => settle(true, id)}
                        />
                    ) : request.kind === "cancel" ? (
                        onCancel && (
                            <button type="button" disabled={busy} onClick={onCancel} className={cn(OW_BTN, "text-rose-700 dark:text-rose-300")}>
                                <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                                {t("orders.shopperRequest.cancelOrder")}
                            </button>
                        )
                    ) : (
                        <>
                            {request.kind === "not_home" && order.delivery_company === "prime" && (
                                <button type="button" disabled={busy} onClick={() => void tellPrime()} className={OW_BTN}>
                                    <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                                    {t("orders.shopperRequest.tellPrime")}
                                </button>
                            )}
                            <button type="button" disabled={busy} onClick={() => void settle(true)} className={cn(OW_BTN, "text-emerald-700 dark:text-emerald-300")}>
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                {t(request.kind === "problem" ? "orders.shopperRequest.solved" : "orders.shopperRequest.done")}
                            </button>
                        </>
                    )}
                    {/* A problem is dealt with, not agreed to or refused. */}
                    {request.kind !== "problem" && (
                        <button type="button" disabled={busy} onClick={() => void settle(false)} className={OW_BTN}>
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                            {t("orders.shopperRequest.decline")}
                        </button>
                    )}
                </div>
            )}
        </section>
    );
}
