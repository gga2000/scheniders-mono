"use client";

import { useState } from "react";
import { Ban, Check, Truck, X } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { usePrimeTicketWrite } from "@/hooks/use-prime-tickets";
import { useAnswerShopperRequest, type ShopperRequestRow } from "@/hooks/use-shopper-requests";
import { toast } from "@/hooks/use-toast";
import { shopperRequestText } from "@/lib/orders/shopper-request-text";
import { PRIME_TICKET_SUBJECT } from "@/lib/prime/ticket-drafts";
import { cn } from "@/lib/utils";
import type { Order } from "@/types/order";
import { OW_BTN } from "./order-window/ui";
import { ReplaceEntry } from "./replace-entry";

const BTN = cn(OW_BTN, "h-10 flex-1 justify-center px-4 font-bold @lg:flex-none");
const YES = cn(BTN, "border-transparent bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-emerald-950 dark:hover:bg-emerald-400");
const STOP = cn(BTN, "border-transparent bg-rose-600 text-white hover:bg-rose-700 dark:bg-rose-500 dark:hover:bg-rose-600");

/** The answer to one open request: a few words if wanted, and the one press that settles it. */
export function ShopperRequestAnswer({ order, request, onCancel }: { order: Order; request: ShopperRequestRow; onCancel?: () => void }) {
    const { t, language } = useLanguage();
    const answer = useAnswerShopperRequest();
    const writeTicket = usePrimeTicketWrite();
    const [reply, setReply] = useState("");
    const [busy, setBusy] = useState(false);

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
    const tellPrime = async () => {
        setBusy(true);
        try {
            const sent = await writeTicket({
                action: "open",
                orderId: order.id,
                subjectCode: PRIME_TICKET_SUBJECT.changeStatus,
                message: t("orders.shopperRequest.primeMessage", { order: order.order_id, text: shopperRequestText(request, t, language) }),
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
        <div className="flex flex-wrap items-center gap-2">
            <input
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                maxLength={300}
                dir="auto"
                placeholder={t("orders.shopperRequest.reply")}
                aria-label={t("orders.shopperRequest.reply")}
                className="h-10 w-full min-w-0 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3 text-left text-[13px] text-foreground focus:outline-none focus:ring-2 focus:ring-rose-300 @lg:w-auto @lg:flex-1 dark:focus:ring-rose-400/40"
            />
            <div className="flex w-full flex-wrap items-center gap-2 @lg:w-auto">
                {request.kind === "exchange" ? (
                    <ReplaceEntry
                        order={order}
                        label={t("orders.shopperRequest.makeExchange")}
                        className={YES}
                        wanted={{ back: request.details.back, want: request.details.want }}
                        onCreated={(id) => settle(true, id)}
                    />
                ) : request.kind === "cancel" ? (
                    onCancel && (
                        <button type="button" disabled={busy} onClick={onCancel} className={STOP}>
                            <Ban className="h-4 w-4" aria-hidden="true" />
                            {t("orders.shopperRequest.cancelOrder")}
                        </button>
                    )
                ) : (
                    <>
                        {request.kind === "not_home" && order.delivery_company === "prime" && (
                            <button type="button" disabled={busy} onClick={() => void tellPrime()} className={BTN}>
                                <Truck className="h-4 w-4" aria-hidden="true" />
                                {t("orders.shopperRequest.tellPrime")}
                            </button>
                        )}
                        <button type="button" disabled={busy} onClick={() => void settle(true)} className={YES}>
                            <Check className="h-4 w-4" aria-hidden="true" />
                            {t(request.kind === "problem" ? "orders.shopperRequest.solved" : "orders.shopperRequest.done")}
                        </button>
                    </>
                )}
                {/* A problem is dealt with, not agreed to or refused. */}
                {request.kind !== "problem" && (
                    <button type="button" disabled={busy} onClick={() => void settle(false)} className={BTN}>
                        <X className="h-4 w-4" aria-hidden="true" />
                        {t("orders.shopperRequest.decline")}
                    </button>
                )}
            </div>
        </div>
    );
}
