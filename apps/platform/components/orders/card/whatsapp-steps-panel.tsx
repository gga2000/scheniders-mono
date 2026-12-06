"use client";

import type { ReactNode } from "react";
import { AlertTriangle, Check, CheckCheck, Clock, History, Smartphone, UserRound, X } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { getDisplayOrderId } from "@/lib/order-format-utils";
import type { StepKey, WaAutoSend, WaMessage, WaReply, WaView } from "@/lib/orders/whatsapp-steps";
import { cn } from "@/lib/utils";
import type { Order } from "@/types/order";
import { WaAvatar } from "./whatsapp-steps-avatar";
import type { useWaText } from "./whatsapp-steps-text";

type Item =
    | { kind: "message"; key: string; m: WaMessage }
    | { kind: "reply"; key: string; r: WaReply }
    | { kind: "upcoming"; key: string; step: StepKey; dueAt: string | null };

const CHIP = "inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[12px] font-semibold";
const CHIP_PLAIN = "bg-stone-100 text-stone-600 dark:bg-white/10 dark:text-stone-300";

function Chip({ className, icon, children }: { className: string; icon?: ReactNode; children: ReactNode }) {
    return (
        <span className={cn(CHIP, className)}>
            {icon}
            <bdi>{children}</bdi>
        </span>
    );
}

/** The message list behind the strip: every send, every answer, and what is still to come. */
export function WhatsAppStepsPanel({
    order,
    view,
    auto,
    text,
    now,
    onClose,
    onOpenHistory,
}: {
    order: Order;
    view: WaView;
    auto: WaAutoSend | null;
    text: ReturnType<typeof useWaText>;
    now: number;
    onClose: () => void;
    onOpenHistory: () => void;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();

    const items: Item[] = [
        ...[
            ...view.messages.map((m): Item & { at: number } => ({ kind: "message", key: m.key, m, at: new Date(m.at).getTime() })),
            ...view.replies.map((r): Item & { at: number } => ({ kind: "reply", key: r.key, r, at: new Date(r.at).getTime() })),
        ].sort((a, b) => a.at - b.at),
        ...(view.strip.mode === "running"
            ? view.strip.steps
                  .filter((s) => !s.message && s.mark === "next")
                  .map((s): Item => ({ kind: "upcoming", key: `next:${s.key}`, step: s.key, dueAt: s.dueAt }))
            : []),
    ];

    return (
        <div dir={dir} className="flex flex-col">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--card-border)] px-4 py-3">
                <div className="flex min-w-0 flex-col">
                    <span className="text-[16px] font-extrabold text-foreground">{t("orders.wa.panel.title")}</span>
                    <span className="truncate text-[12px] text-muted">
                        <bdi>{order.customer_name}</bdi> · <bdi>#{getDisplayOrderId(order.order_id)}</bdi>
                    </span>
                </div>
                <button
                    type="button"
                    onClick={onClose}
                    aria-label={t("orders.wa.panel.close")}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--background)] text-muted transition-colors hover:text-foreground dark:bg-white/5"
                >
                    <X className="h-4 w-4" aria-hidden="true" />
                </button>
            </div>

            <ol className="flex max-h-[min(60vh,460px)] flex-col overflow-y-auto px-4 pt-3.5">
                {items.map((item, i) => (
                    <li key={item.key} className="flex gap-3">
                        <div className="flex w-7 shrink-0 flex-col items-center">
                            <Rail item={item} text={text} />
                            {i < items.length - 1 && <span className="min-h-3.5 w-0.5 flex-1 bg-stone-200 dark:bg-white/10" />}
                        </div>
                        <div className="flex min-w-0 flex-1 flex-col gap-1.5 pb-3.5">
                            {item.kind === "message" && <MessageBody m={item.m} view={view} auto={auto} text={text} now={now} />}
                            {item.kind === "reply" && <ReplyBody r={item.r} text={text} now={now} />}
                            {item.kind === "upcoming" && <UpcomingBody step={item.step} dueAt={item.dueAt} view={view} auto={auto} text={text} now={now} />}
                        </div>
                    </li>
                ))}
            </ol>

            <div className="flex items-center justify-between gap-3 border-t border-[var(--card-border)] bg-[var(--background)] px-4 py-2.5 dark:bg-white/5">
                <span className="text-[12px] leading-snug text-muted">{t("orders.wa.panel.readNote")}</span>
                <button
                    type="button"
                    onClick={onOpenHistory}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--card-border)] bg-[var(--card)] px-2.5 py-1.5 text-[13px] font-bold text-foreground transition-colors hover:border-stone-300 dark:hover:border-white/20"
                >
                    <History className="h-3.5 w-3.5" aria-hidden="true" />
                    {t("orders.wa.panel.history")}
                </button>
            </div>
        </div>
    );
}

function Rail({ item, text }: { item: Item; text: ReturnType<typeof useWaText> }) {
    if (item.kind === "message") return <WaAvatar sender={item.m.sender} people={text.people} size="md" />;
    if (item.kind === "reply") {
        return (
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-300">
                <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
        );
    }
    return (
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-slate-300 text-slate-400 dark:border-slate-600">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
    );
}

function titleOf(purpose: WaMessage["purpose"], view: WaView, text: ReturnType<typeof useWaText>, auto: WaAutoSend | null, bot: boolean): string {
    // The shop's discount percent is known only for the automatic discount.
    if (purpose === "discount" && bot && auto) return text.stepLabel("discount", view.discountPercent);
    return text.title(purpose);
}

function MessageBody({ m, view, auto, text, now }: { m: WaMessage; view: WaView; auto: WaAutoSend | null; text: ReturnType<typeof useWaText>; now: number }) {
    return (
        <>
            <div className="flex flex-wrap items-baseline gap-x-1.5">
                <span className="text-[15px] font-extrabold text-foreground">{titleOf(m.purpose, view, text, auto, m.sender.kind === "bot")}</span>
                <span className="text-[12px] text-muted">
                    · <bdi>{text.senderName(m.sender)}</bdi>
                </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
                {m.via === "phone" ? (
                    <Chip className={CHIP_PLAIN} icon={<Smartphone className="h-3 w-3" aria-hidden="true" />}>
                        {text.t("orders.wa.chip.phone", { time: text.when(m.at, now) })}
                    </Chip>
                ) : (
                    <>
                        <Chip className={CHIP_PLAIN} icon={<Check className="h-3 w-3" aria-hidden="true" />}>
                            {text.t("orders.wa.chip.sent", { time: text.when(m.at, now) })}
                        </Chip>
                        {m.deliveredAt && (
                            <Chip className={CHIP_PLAIN} icon={<CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />}>
                                {text.t("orders.wa.chip.delivered", { time: text.when(m.deliveredAt, now) })}
                            </Chip>
                        )}
                        {m.readAt && (
                            <Chip className="bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300" icon={<CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />}>
                                {text.t("orders.wa.chip.read", { time: text.when(m.readAt, now) })}
                            </Chip>
                        )}
                        {m.state === "failed" && (
                            <Chip className="bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300" icon={<AlertTriangle className="h-3 w-3" aria-hidden="true" />}>
                                {text.t("orders.wa.chip.failed", { reason: text.failure(m.failure) })}
                            </Chip>
                        )}
                    </>
                )}
            </div>
        </>
    );
}

function ReplyBody({ r, text, now }: { r: WaReply; text: ReturnType<typeof useWaText>; now: number }) {
    return (
        <>
            <span className="text-[15px] font-extrabold text-foreground">
                {r.text ? text.t("orders.wa.reply.wrote") : text.t("orders.wa.reply.pressed", { button: r.button ?? "" })}
            </span>
            {r.text && (
                <span className="self-stretch whitespace-pre-wrap break-words rounded-xl border border-green-100 bg-green-50 px-2.5 py-1.5 text-[13.5px] text-foreground dark:border-green-500/20 dark:bg-green-500/10">
                    <bdi>{r.text}</bdi>
                </span>
            )}
            <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[12px] text-muted">{text.when(r.at, now)}</span>
                {r.action === "confirmed" && <Chip className="bg-green-100 text-green-800 dark:bg-green-500/15 dark:text-green-200">{text.t("orders.wa.reply.confirmed")}</Chip>}
                {r.action === "cancelled" && <Chip className="bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-200">{text.t("orders.wa.reply.cancelled")}</Chip>}
            </div>
        </>
    );
}

function UpcomingBody({
    step,
    dueAt,
    view,
    auto,
    text,
    now,
}: {
    step: StepKey;
    dueAt: string | null;
    view: WaView;
    auto: WaAutoSend | null;
    text: ReturnType<typeof useWaText>;
    now: number;
}) {
    const label = dueAt
        ? text.t(auto ? "orders.wa.chip.upcoming" : "orders.wa.chip.due", { when: text.whenNext(dueAt, now) })
        : text.t("orders.wa.chip.later");
    return (
        <>
            <div className="flex flex-wrap items-baseline gap-x-1.5">
                <span className="text-[15px] font-extrabold text-muted">{text.stepLabel(step, view.discountPercent)}</span>
                {auto && <span className="text-[12px] text-muted">· {text.senderName({ kind: "bot" })}</span>}
            </div>
            <div className="flex flex-wrap gap-1.5">
                <Chip className="border border-dashed border-slate-300 text-slate-500 dark:border-slate-600 dark:text-slate-400">{label}</Chip>
            </div>
        </>
    );
}
