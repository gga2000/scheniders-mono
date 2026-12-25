"use client";

import { useState, type ReactNode } from "react";
import { Check, Ellipsis, MapPinned, MessageCircle, MessageSquareText, OctagonX, PackageCheck, Pencil, Phone, RotateCcw, RotateCw, TriangleAlert, Undo2 } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@scheniders/ui/popover";
import { useLanguage } from "@/hooks/use-language";
import { usePrimeAddressLink } from "@/hooks/use-prime-address";
import { usePrimeCloseDelivered, usePrimeProblemMark } from "@/hooks/use-prime-shipments";
import { toast } from "@/hooks/use-toast";
import { fillName, savedName } from "@/lib/greeting-name";
import { openWhatsAppChat } from "@/lib/open-whatsapp-chat";
import { generateWhatsAppLink } from "@/lib/utils";
import { primeAnswerMap, type PrimeAddressAnswer } from "@/lib/prime/address-answer";
import type { PrimeShipmentView } from "@/lib/prime/chip-state";
import { primePostponedDay, type PrimeNextAction, type PrimeNextStep, type PrimeNextWhy } from "@/lib/prime/next-step";
import { formatPrimeDay } from "@/lib/prime/when";
import { primeAddressDraft, primeTopicDraft, type PrimeDraftTopic, type PrimeTicketDraft } from "@/lib/prime/ticket-drafts";
import type { PrimeWorkItem, PrimeWorkKind } from "@/lib/prime/work";
import { cn } from "@/lib/utils";
import { PRIME_WHATSAPP_TEXT, PrimeHandledForm, primeHandledPopover } from "./prime-problem-actions";
import { PrimeWarningPreview, primeWarningLines, primeWarningPopover } from "./prime-warning-button";

/** The WhatsApp that fits the step: ask for a day, else the problem's own text. */
const WHY_TEXT: Partial<Record<PrimeNextWhy, string>> = {
    dayLater: "prime.problems.wa.dayLater",
    dayUnknown: "prime.problems.wa.postponed",
};

/** Steps whose question to Prime is already written. */
const ASK_TOPIC: Partial<Record<PrimeNextWhy, PrimeDraftTopic>> = { late: "late", stuck: "stuck", notPicked: "notPicked", already: "already" };

/** Kinds still out with a driver or a branch: Prime can be asked to stop and bring the parcel back. */
const CAN_STOP: ReadonlySet<PrimeWorkKind> = new Set<PrimeWorkKind>(["failed", "postponed", "late", "stuck"]);

/** Kinds where a better address can still save the delivery. */
const CAN_ASK_ADDRESS: ReadonlySet<PrimeWorkKind> = new Set<PrimeWorkKind>(["failed", "postponed", "returning"]);

const main =
    "inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--ink)] px-4 text-[13px] font-semibold text-white shadow-sm transition-transform hover:scale-[1.02] active:scale-[0.98] dark:bg-white dark:text-[var(--ink)]";
const more =
    "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#E7E5E4] bg-white text-[#1E1E1E] transition-colors hover:bg-[#F5F3EF] data-[state=open]:bg-[#F5F3EF] dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-white/10";
const item =
    "flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] font-semibold text-foreground transition-colors hover:bg-black/[0.05] disabled:opacity-60 dark:hover:bg-white/10";

/**
 * A work-list row's actions: one main button chosen for the parcel's problem,
 * and «…» with every other step (call, WhatsApp, the failed-delivery warning,
 * send again or ask Prime, handled). Nothing the old five buttons did is gone;
 * the warning and the handled note open inside the same small window.
 */
export function PrimeRowActions({
    problem,
    next,
    days,
    view,
    order,
    canResend,
    answer = null,
    onResend,
    onAskPrime,
}: {
    problem: Pick<PrimeWorkItem, "orderId" | "kind" | "handled">;
    /** The step that fits it best (lib/prime/next-step): the main button. */
    next: PrimeNextStep;
    /** Whole days it has waited, for the message to Prime. */
    days: number;
    view: PrimeShipmentView;
    order: { id: string; phone: string; customer_name: string; order_id: string; status: string; is_return?: boolean };
    canResend: boolean;
    /** The address the customer sent through their link, while it is news. */
    answer?: PrimeAddressAnswer | null;
    onResend: () => void;
    onAskPrime: (draft?: PrimeTicketDraft) => void;
}) {
    const { t, language } = useLanguage();
    const mark = usePrimeProblemMark();
    const closeDelivered = usePrimeCloseDelivered();
    const addressLink = usePrimeAddressLink();
    const [menu, setMenu] = useState<"closed" | "list" | "warning" | "handled">("closed");
    const [busy, setBusy] = useState(false);
    const hasPhone = order.phone !== "";
    const warning = problem.handled ? null : primeWarningLines(view, order);
    const chosen = next.action;
    const parcel = { orderNumber: order.order_id, caseId: view.caseId, days };
    const topic = ASK_TOPIC[next.why];
    const day = primePostponedDay(view);
    const whatsapp = () => openWhatsAppChat(order.phone, fillName(t(WHY_TEXT[next.why] ?? PRIME_WHATSAPP_TEXT[problem.kind], { order: order.order_id, day: day ? formatPrimeDay(day, language) : "" }), savedName(order.customer_name)), t);
    const save = async (body: Parameters<typeof mark>[0]) => {
        setBusy(true);
        try {
            if (!(await mark(body))) throw new Error("not saved");
            setMenu("closed");
        } catch {
            toast.error(t("prime.problems.saveFailed"));
        } finally {
            setBusy(false);
        }
    };

    // The chat opens in the click itself and gets its link a moment later: a tab opened after the wait is blocked.
    const askAddress = async () => {
        const chat = window.open("", "_blank");
        setBusy(true);
        try {
            const link = await addressLink(order.id);
            const text = fillName(t("prime.problems.wa.addressLink", { order: order.order_id, link }), savedName(order.customer_name));
            if (chat && !chat.closed) chat.location.href = generateWhatsAppLink(order.phone, text);
            else openWhatsAppChat(order.phone, text, t);
        } catch {
            chat?.close();
            toast.error(t("prime.address.linkFailed"));
        } finally {
            setBusy(false);
        }
    };

    const close = async () => {
        setBusy(true);
        try {
            const problemWith = await closeDelivered(order.id);
            if (problemWith === null) toast.success(t("prime.settle.done", { order: order.order_id }));
            else toast.error(t(problemWith === "amount_differs" ? "prime.settle.amountDiffers" : "prime.settle.failed"));
        } catch {
            toast.error(t("prime.settle.failed"));
        } finally {
            setBusy(false);
        }
    };

    const actions: Record<PrimeNextAction, { icon: ReactNode; label: string; run: () => void; href?: string } | null> = {
        resend: canResend ? { icon: <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />, label: t("prime.page.newAttempt"), run: onResend } : null,
        call: hasPhone ? { icon: <Phone className="h-3.5 w-3.5" aria-hidden="true" />, label: t("prime.problems.call"), run: () => undefined, href: `tel:${order.phone}` } : null,
        whatsapp: !hasPhone
            ? null
            : next.why === "address"
              ? { icon: <MapPinned className="h-3.5 w-3.5" aria-hidden="true" />, label: t("prime.address.ask"), run: () => void askAddress() }
              : { icon: <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />, label: t("prime.problems.whatsapp"), run: whatsapp },
        ask: { icon: <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />, label: t("prime.page.askPrime"), run: () => onAskPrime(answer ? primeAddressDraft(parcel, answer.address, primeAnswerMap(answer), t) : topic && primeTopicDraft(topic, parcel, t)) },
        close: { icon: <PackageCheck className="h-3.5 w-3.5" aria-hidden="true" />, label: t(order.is_return ? "prime.settle.closeRefund" : "prime.settle.close"), run: () => void close() },
        fix: { icon: <Pencil className="h-3.5 w-3.5" aria-hidden="true" />, label: t("prime.settle.fix"), run: () => undefined, href: `/orders?order=${order.id}` },
        letback: problem.handled
            ? null
            : {
                  icon: <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />,
                  label: t("prime.next.letback"),
                  run: () => void save({ action: "handled", orderId: problem.orderId, note: t("prime.next.letbackNote") }),
              },
    };
    const top = actions[chosen] ?? actions.ask;
    const rest = (["call", "whatsapp", "resend", "ask"] as const).filter((id) => id !== chosen && actions[id] !== null);

    return (
        <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
            {top &&
                (top.href ? (
                    <a href={top.href} data-prime-main={chosen} className={main} title={chosen === "call" ? order.phone : undefined}>
                        {top.icon}
                        {top.label}
                    </a>
                ) : (
                    <button type="button" data-prime-main={chosen} disabled={busy} onClick={top.run} className={main}>
                        {top.icon}
                        {top.label}
                    </button>
                ))}
            <Popover open={menu !== "closed"} onOpenChange={(next) => setMenu(next ? "list" : "closed")}>
                <PopoverTrigger asChild>
                    <button type="button" data-prime-more aria-label={t("prime.row.more")} className={more}>
                        <Ellipsis className="h-4 w-4" aria-hidden="true" />
                    </button>
                </PopoverTrigger>
                <PopoverContent
                    align="end"
                    sideOffset={8}
                    collisionPadding={16}
                    className={menu === "warning" ? primeWarningPopover : menu === "handled" ? primeHandledPopover : "z-[9999] w-[230px] rounded-xl border-(--card-border) bg-[var(--card)] p-1.5 shadow-xl dark:bg-gray-900"}
                >
                    {menu === "warning" && warning ? (
                        <PrimeWarningPreview order={order} lines={warning} onDone={() => setMenu("closed")} />
                    ) : menu === "handled" ? (
                        <PrimeHandledForm orderId={problem.orderId} onDone={() => setMenu("closed")} />
                    ) : (
                        <div role="menu" className="flex flex-col">
                            {rest.map((id) => {
                                const action = actions[id];
                                if (!action) return null;
                                return action.href ? (
                                    <a key={id} role="menuitem" href={action.href} data-prime-menu={id} className={item} onClick={() => setMenu("closed")}>
                                        {action.icon}
                                        {action.label}
                                    </a>
                                ) : (
                                    <button
                                        key={id}
                                        type="button"
                                        role="menuitem"
                                        data-prime-menu={id}
                                        className={item}
                                        onClick={() => {
                                            setMenu("closed");
                                            action.run();
                                        }}
                                    >
                                        {action.icon}
                                        {action.label}
                                    </button>
                                );
                            })}
                            {hasPhone && next.why !== "address" && CAN_ASK_ADDRESS.has(problem.kind) && (
                                <button
                                    type="button"
                                    role="menuitem"
                                    data-prime-menu="address"
                                    className={item}
                                    onClick={() => {
                                        setMenu("closed");
                                        void askAddress();
                                    }}
                                >
                                    <MapPinned className="h-3.5 w-3.5" aria-hidden="true" />
                                    {t("prime.address.ask")}
                                </button>
                            )}
                            {warning && (
                                <button type="button" role="menuitem" data-prime-warning className={item} onClick={() => setMenu("warning")}>
                                    <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" />
                                    {t("prime.warning.button")}
                                </button>
                            )}
                            {CAN_STOP.has(problem.kind) && (
                                <button
                                    type="button"
                                    role="menuitem"
                                    data-prime-menu="stop"
                                    className={item}
                                    onClick={() => {
                                        setMenu("closed");
                                        onAskPrime(primeTopicDraft("stop", parcel, t));
                                    }}
                                >
                                    <OctagonX className="h-3.5 w-3.5" aria-hidden="true" />
                                    {t("prime.stop.button")}
                                </button>
                            )}
                            <span aria-hidden="true" className="my-1 h-px bg-[var(--card-border)]" />
                            {problem.handled ? (
                                <button type="button" role="menuitem" data-prime-menu="reopen" disabled={busy} className={item} onClick={() => void save({ action: "reopen", orderId: problem.orderId })}>
                                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                    {t("prime.problems.reopen")}
                                </button>
                            ) : (
                                <button type="button" role="menuitem" data-prime-menu="handled" className={cn(item, "text-[#165C39] dark:text-emerald-300")} onClick={() => setMenu("handled")}>
                                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                    {t("prime.problems.handled")}
                                </button>
                            )}
                        </div>
                    )}
                </PopoverContent>
            </Popover>
        </div>
    );
}
