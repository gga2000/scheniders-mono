"use client";

import { useState, type ReactNode } from "react";
import { Check, Ellipsis, MessageCircle, MessageSquareText, Phone, RotateCcw, RotateCw, TriangleAlert } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@scheniders/ui/popover";
import { useLanguage } from "@/hooks/use-language";
import { usePrimeProblemMark } from "@/hooks/use-prime-shipments";
import { toast } from "@/hooks/use-toast";
import { openWhatsAppChat } from "@/lib/open-whatsapp-chat";
import type { PrimeShipmentView } from "@/lib/prime/chip-state";
import type { PrimeProblem } from "@/lib/prime/problems";
import { cn } from "@/lib/utils";
import { PRIME_WHATSAPP_TEXT, PrimeHandledForm, primeHandledPopover } from "./prime-problem-actions";
import { PrimeWarningPreview, primeWarningLines, primeWarningPopover } from "./prime-warning-button";

type Action = "resend" | "call" | "whatsapp" | "ask";

/** Prime's reasons where the customer's phone is off or out of reach: a WhatsApp gets read later, a call does not. */
const PHONE_OFF = new Set(["CLS", "PHONE_NOT_INSERVICE", "NO_WE", "CUST_NOT_AVAILABLE", "AWAY_NOONETO_RCV"]);

/** The one step that fits the parcel best: send it again when it can be, else what Prime's reason calls for. */
export function primeMainAction(problem: Pick<PrimeProblem, "kind">, view: PrimeShipmentView, canResend: boolean, hasPhone: boolean): Action {
    if (canResend) return "resend";
    const reason = (view.returnReason ?? view.postponeReason)?.trim() ?? "";
    if (hasPhone && reason === "NO_ANSWER") return "call";
    if (hasPhone && (PHONE_OFF.has(reason) || problem.kind === "postponed")) return "whatsapp";
    return "ask";
}

const main =
    "inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--ink)] bg-white px-3.5 text-[13px] font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--ink)] hover:text-white dark:border-white dark:bg-transparent dark:text-white dark:hover:bg-white dark:hover:text-[var(--ink)]";
const more =
    "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#E7E5E4] bg-white text-[#1E1E1E] transition-colors hover:bg-[#F5F3EF] data-[state=open]:bg-[#F5F3EF] dark:border-white/10 dark:bg-white/5 dark:text-white dark:hover:bg-white/10";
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
    view,
    order,
    canResend,
    onResend,
    onAskPrime,
}: {
    problem: Pick<PrimeProblem, "orderId" | "kind" | "handled">;
    view: PrimeShipmentView;
    order: { id: string; phone: string; customer_name: string; order_id: string; status: string };
    canResend: boolean;
    onResend: () => void;
    onAskPrime: () => void;
}) {
    const { t } = useLanguage();
    const mark = usePrimeProblemMark();
    const [menu, setMenu] = useState<"closed" | "list" | "warning" | "handled">("closed");
    const [busy, setBusy] = useState(false);
    const hasPhone = order.phone !== "";
    const warning = problem.handled ? null : primeWarningLines(view, order);
    const chosen = primeMainAction(problem, view, canResend, hasPhone);
    const whatsapp = () => openWhatsAppChat(order.phone, t(PRIME_WHATSAPP_TEXT[problem.kind], { name: order.customer_name, order: order.order_id }), t);
    const reopen = async () => {
        setBusy(true);
        try {
            if (!(await mark({ action: "reopen", orderId: problem.orderId }))) throw new Error("not saved");
            setMenu("closed");
        } catch {
            toast.error(t("prime.problems.saveFailed"));
        } finally {
            setBusy(false);
        }
    };

    const actions: Record<Action, { icon: ReactNode; label: string; run: () => void; href?: string } | null> = {
        resend: canResend ? { icon: <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />, label: t("prime.page.newAttempt"), run: onResend } : null,
        call: hasPhone ? { icon: <Phone className="h-3.5 w-3.5" aria-hidden="true" />, label: t("prime.problems.call"), run: () => undefined, href: `tel:${order.phone}` } : null,
        whatsapp: hasPhone ? { icon: <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />, label: t("prime.problems.whatsapp"), run: whatsapp } : null,
        ask: { icon: <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />, label: t("prime.page.askPrime"), run: onAskPrime },
    };
    const top = actions[chosen];
    const rest = (["call", "whatsapp", "resend", "ask"] as const).filter((id) => id !== chosen && actions[id] !== null);

    return (
        <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
            {top &&
                (top.href ? (
                    <a href={top.href} data-prime-main={chosen} className={main} title={order.phone}>
                        {top.icon}
                        {top.label}
                    </a>
                ) : (
                    <button type="button" data-prime-main={chosen} onClick={top.run} className={main}>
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
                            {warning && (
                                <button type="button" role="menuitem" data-prime-warning className={item} onClick={() => setMenu("warning")}>
                                    <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" />
                                    {t("prime.warning.button")}
                                </button>
                            )}
                            <span aria-hidden="true" className="my-1 h-px bg-[var(--card-border)]" />
                            {problem.handled ? (
                                <button type="button" role="menuitem" data-prime-menu="reopen" disabled={busy} className={item} onClick={() => void reopen()}>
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
