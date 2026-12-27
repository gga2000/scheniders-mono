"use client";

import { MessageSquareText, OctagonX, ReceiptText } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { PrimeBoardOrder } from "@/hooks/use-prime-board";
import { usePrimeTicketChat, type PrimeTicketView } from "@/hooks/use-prime-tickets";
import type { PrimeShipmentView } from "@/lib/prime/chip-state";
import { primeTopicDraft, type PrimeTicketDraft } from "@/lib/prime/ticket-drafts";
import { primeTrack } from "@/lib/prime/track";
import { primeWhen } from "@/lib/prime/when";
import { cn } from "@/lib/utils";
import { PrimeTellCustomer } from "./prime-tell-customer";
import { PrimeNote } from "./prime-note";

const DAY_MS = 86_400_000;
/** The last messages are enough to know where a ticket stands; the whole chat is on the tickets tab. */
const CHAT_LINES = 3;

const button =
    "inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#E7E5E4] bg-white px-3.5 text-[13px] font-semibold text-[#1E1E1E] transition-colors hover:bg-[#F5F3EF] dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-white/10";

/**
 * The rest of a parcel's story, under its journey and money in the delivery
 * page's drawer (ideas v9, n6): the payment that paid for it, the chat with
 * Prime about it, and a ready ticket that stops the delivery.
 */
export function PrimeParcelMore({
    order,
    view,
    paymentId,
    tickets,
    cash,
    readAt,
    onAskPrime,
}: {
    order: Pick<PrimeBoardOrder, "order_id" | "customer_name" | "phone">;
    view: PrimeShipmentView;
    /** The Prime payment that paid the store for it, once Prime did. */
    paymentId: number | null;
    /** This parcel's tickets with Prime, newest first. */
    tickets: readonly PrimeTicketView[];
    /** What the driver collects at the door. */
    cash: number;
    readAt: number;
    onAskPrime: (draft?: PrimeTicketDraft) => void;
}) {
    const { t } = useLanguage();
    const { state, stop } = primeTrack(view);
    const ticket = tickets.find((x) => x.open) ?? tickets[0] ?? null;
    const onRoad = view.cancelledAt === null && stop > 0 && (state === "moving" || state === "postponed" || state === "needs_you");
    const days = Math.max(0, Math.floor((readAt - Date.parse(view.statusChangedAt ?? view.sentAt)) / DAY_MS));

    return (
        <div data-prime-more-panel className="flex flex-col gap-3 px-6 pb-6 max-md:px-4">
            <PrimeTellCustomer order={order} view={view} cash={cash} readAt={readAt} />
            <PrimeNote icon={ReceiptText} title={paymentId === null ? t("prime.paidBy.none") : t("prime.paidBy.payment", { id: paymentId })}>
                {paymentId === null ? t(state === "delivered" ? "prime.paidBy.soon" : "prime.paidBy.notDelivered") : null}
            </PrimeNote>
            <section className="flex flex-col gap-3 rounded-[18px] border border-[#EFECE6] bg-white p-[18px] dark:border-white/10 dark:bg-white/[0.03]">
                <div className="flex items-center justify-between gap-3 max-md:flex-wrap">
                    <h3 className="text-sm font-bold text-foreground">{t("prime.more.chat")}</h3>
                    <div className="flex gap-2">
                        {onRoad && (
                            <button type="button" data-prime-stop onClick={() => onAskPrime(primeTopicDraft("stop", { orderNumber: order.order_id, caseId: view.caseId, days }, t))} className={button}>
                                <OctagonX className="h-3.5 w-3.5" aria-hidden="true" />
                                {t("prime.stop.button")}
                            </button>
                        )}
                        <button type="button" onClick={() => onAskPrime()} className={button}>
                            <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />
                            {t("prime.page.askPrime")}
                        </button>
                    </div>
                </div>
                <LastMessages ticket={ticket} />
            </section>
        </div>
    );
}

function LastMessages({ ticket }: { ticket: PrimeTicketView | null }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const chat = usePrimeTicketChat(ticket?.ticketId ?? null);
    if (!ticket) {
        return (
            <p dir={dir} className="text-left text-[13px] text-muted">
                {t("prime.more.noChat")}
            </p>
        );
    }
    if (chat.isPending) return <div className="h-16 animate-pulse rounded-xl bg-black/[0.03] dark:bg-white/5" aria-busy="true" />;
    if (chat.isError) return <p className="text-[13px] text-muted">{t("orders.prime.unreachable")}</p>;
    return (
        <ol className="flex flex-col gap-2">
            {chat.data.messages.slice(-CHAT_LINES).map((m, i) => (
                <li
                    key={m.id ?? i}
                    className={cn("max-w-[85%] rounded-2xl px-3.5 py-2 text-[13px]", m.fromPrime ? "self-start bg-[#F1F5FB] text-foreground dark:bg-sky-400/10" : "self-end bg-[#1E1E1E] text-white")}
                >
                    <span dir={dir} className="block text-left text-[11px] opacity-70 dark:opacity-100">
                        {m.fromPrime ? t("prime.page.title") : t("prime.page.you")}
                        {m.at && <> · {primeWhen(m.at, t, language)}</>}
                    </span>
                    <p dir="auto" className="whitespace-pre-wrap leading-relaxed">
                        {m.text ?? t("prime.page.attachment")}
                    </p>
                </li>
            ))}
        </ol>
    );
}
