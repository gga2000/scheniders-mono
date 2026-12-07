"use client";

import type { ReactNode } from "react";
import { AlertTriangle, Check, CheckCheck, Clock, History, MessageSquareText, PhoneCall, Send, Smartphone, UserRound, X, type LucideIcon } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { getDisplayOrderId } from "@/lib/order-format-utils";
import type { StepKey, WaAutoSend, WaMessage, WaReply, WaView } from "@/lib/orders/whatsapp-steps";
import { cn } from "@/lib/utils";
import type { Order } from "@/types/order";
import { WaAvatar } from "./whatsapp-steps-avatar";
import type { useWaText } from "./whatsapp-steps-text";

type WaText = ReturnType<typeof useWaText>;

export type HistoryItem =
    | { kind: "message"; key: string; m: WaMessage }
    | { kind: "reply"; key: string; r: WaReply }
    | { kind: "upcoming"; key: string; step: StepKey; dueAt: string | null };

type HeroTone = "ok" | "no" | "warn" | "calm" | "info";

interface Hero {
    title: string;
    sub: string | null;
    tone: HeroTone;
    Icon: LucideIcon;
}

const HERO_ICON: Record<HeroTone, string> = {
    ok: "bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-300",
    no: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
    warn: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
    calm: "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300",
    info: "bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300",
};
const HERO_TITLE: Record<HeroTone, string> = {
    ok: "text-green-700 dark:text-green-300",
    no: "text-rose-700 dark:text-rose-300",
    warn: "text-amber-700 dark:text-amber-400",
    calm: "text-foreground",
    info: "text-foreground",
};

/**
 * The top of the box: the one thing to know, in the strip's own words, big
 * (Ali 12-07: "my eyes go all over the place"). Everything under it is the
 * record that backs it up.
 */
function heroOf(view: WaView, auto: WaAutoSend | null, text: WaText, now: number): Hero {
    const { strip } = view;
    if (strip.mode === "done") {
        if (!strip.line) return { title: text.t("orders.wa.panel.title"), sub: null, tone: "info", Icon: MessageSquareText };
        const { head, tail, tone } = text.line(strip.line, now);
        const Icon = tone === "ok" ? Check : tone === "no" ? X : tone === "warn" ? AlertTriangle : MessageSquareText;
        return { title: head, sub: tail, tone, Icon };
    }
    const caption = strip.caption;
    switch (caption?.kind) {
        case "call":
            return { title: text.t("orders.wa.hero.call"), sub: text.t("orders.wa.hero.callSub"), tone: "warn", Icon: PhoneCall };
        case "text":
            return { title: text.t("orders.wa.hero.text"), sub: text.t("orders.wa.hero.textSub"), tone: "warn", Icon: MessageSquareText };
        case "failed":
            return { title: text.t("orders.wa.hero.failed", { step: text.stepName(caption.step) }), sub: text.failure(caption.failure), tone: "warn", Icon: AlertTriangle };
        case "due":
            return { title: text.t("orders.wa.hero.due", { step: text.stepName(caption.step) }), sub: text.t("orders.wa.hero.dueSub"), tone: "warn", Icon: Send };
        default: {
            const next = strip.upcoming[0];
            const sub = next
                ? `${text.stepLabel(next.step, view.discountPercent)} · ${text.t(auto ? "orders.wa.chip.upcoming" : "orders.wa.chip.due", { when: text.whenNext(next.at, now) })}`
                : caption
                  ? text.caption(caption, now).line
                  : null;
            return { title: text.t("orders.wa.hero.waiting"), sub, tone: "calm", Icon: Clock };
        }
    }
}

/** The message list behind the strip: the answer on top, then every send, every answer, and what is still to come. */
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
    text: WaText;
    now: number;
    onClose: () => void;
    onOpenHistory: () => void;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const hero = heroOf(view, auto, text, now);

    const items = historyItemsOf(view);

    return (
        <div dir={dir} role="group" aria-label={t("orders.wa.panel.title")} className="flex flex-col">
            <div className="flex items-start gap-3 px-[18px] pb-4 pt-[18px]" data-testid="whatsapp-steps-hero" data-tone={hero.tone}>
                <span className={cn("flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full", HERO_ICON[hero.tone])}>
                    <hero.Icon className="h-[19px] w-[19px]" strokeWidth={2.4} aria-hidden="true" />
                </span>
                <div className="flex min-w-0 flex-1 flex-col">
                    <span className={cn("text-[20px] font-extrabold leading-tight", HERO_TITLE[hero.tone])}>
                        <bdi>{hero.title}</bdi>
                    </span>
                    {hero.sub && (
                        <span className="mt-0.5 text-[13.5px] text-muted">
                            <bdi>{hero.sub}</bdi>
                        </span>
                    )}
                </div>
                <button
                    type="button"
                    onClick={onClose}
                    aria-label={t("orders.wa.panel.close")}
                    className="-m-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-stone-400 transition-colors hover:bg-[var(--background)] hover:text-foreground dark:hover:bg-white/5"
                >
                    <X className="h-[17px] w-[17px]" aria-hidden="true" />
                </button>
            </div>

            {items.length > 0 && (
                <WhatsAppHistoryList
                    items={items}
                    view={view}
                    auto={auto}
                    text={text}
                    now={now}
                    className="max-h-[min(55vh,420px)] overflow-y-auto border-t border-[var(--card-border)] px-[18px] pb-1 pt-3.5"
                />
            )}

            <div className="flex items-center justify-between gap-3 border-t border-[var(--card-border)] px-[18px] py-2.5">
                <span className="min-w-0 truncate text-[13px] text-muted">
                    <bdi>{order.customer_name}</bdi> · <bdi>#{getDisplayOrderId(order.order_id)}</bdi>
                </span>
                <button
                    type="button"
                    onClick={onOpenHistory}
                    className="-me-2 inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1 text-[13.5px] font-bold text-foreground transition-colors hover:bg-[var(--background)] dark:hover:bg-white/5"
                >
                    <History className="h-[15px] w-[15px]" aria-hidden="true" />
                    {t("orders.wa.panel.history")}
                </button>
            </div>
        </div>
    );
}

/** Every message and answer in time order, then the bot's sends still to come. */
export function historyItemsOf(view: WaView): HistoryItem[] {
    return [
        ...[
            ...view.messages.map((m): HistoryItem & { at: number } => ({ kind: "message", key: m.key, m, at: new Date(m.at).getTime() })),
            ...view.replies.map((r): HistoryItem & { at: number } => ({ kind: "reply", key: r.key, r, at: new Date(r.at).getTime() })),
        ].sort((a, b) => a.at - b.at),
        ...(view.strip.mode === "running"
            ? view.strip.steps
                  .filter((s) => !s.message && s.mark === "next")
                  .map((s): HistoryItem => ({ kind: "upcoming", key: `next:${s.key}`, step: s.key, dueAt: s.dueAt }))
            : []),
    ];
}

/** The record as a list: the card's WhatsApp box and the message window both show it. */
export function WhatsAppHistoryList({
    items,
    view,
    auto,
    text,
    now,
    className,
}: {
    items: HistoryItem[];
    view: WaView;
    auto: WaAutoSend | null;
    text: WaText;
    now: number;
    className?: string;
}) {
    return (
        <ol className={cn("grid grid-cols-[max-content_22px_minmax(0,1fr)_max-content] gap-x-2.5", className)}>
            {items.map((item, i) => (
                <Row key={item.key} item={item} last={i === items.length - 1} view={view} auto={auto} text={text} now={now} />
            ))}
        </ol>
    );
}

/** One line of the record: time | who | what | how far it got. The four columns line up down the list. */
function Row({ item, last, view, auto, text, now }: { item: HistoryItem; last: boolean; view: WaView; auto: WaAutoSend | null; text: WaText; now: number }) {
    const upcoming = item.kind === "upcoming";
    const time =
        item.kind === "message"
            ? text.when(item.m.at, now)
            : item.kind === "reply"
              ? text.when(item.r.at, now)
              : item.dueAt
                ? text.whenNext(item.dueAt, now)
                : text.t("orders.wa.chip.later");

    return (
        <li className="contents" data-kind={item.kind}>
            <span className={cn("pb-3 text-[13px] leading-[22px] tabular-nums", upcoming ? "text-slate-400 dark:text-slate-500" : "text-muted")}>
                <bdi>{time}</bdi>
            </span>
            <span className="relative flex justify-center pb-3">
                <Rail item={item} text={text} />
                {!last && <span className="absolute bottom-0.5 top-[26px] w-0.5 rounded-full bg-stone-200 dark:bg-white/10" aria-hidden="true" />}
            </span>
            <div className="flex min-w-0 flex-col gap-1.5 pb-3">
                {item.kind === "message" && <MessageLine m={item.m} view={view} auto={auto} text={text} />}
                {item.kind === "reply" && <ReplyLine r={item.r} text={text} />}
                {/* Still to come: faded, with its time; the top line already says who sends it. */}
                {item.kind === "upcoming" && <Line muted>{text.stepLabel(item.step, view.discountPercent)}</Line>}
            </div>
            <span className="pb-3 text-[12.5px] leading-[22px]">
                {item.kind === "message" && <MessageState m={item.m} text={text} now={now} />}
            </span>
        </li>
    );
}

function Rail({ item, text }: { item: HistoryItem; text: WaText }) {
    if (item.kind === "message") return <WaAvatar sender={item.m.sender} people={text.people} size="md" />;
    if (item.kind === "reply") {
        return (
            <span className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-300">
                <UserRound className="h-3 w-3" strokeWidth={2.4} aria-hidden="true" />
            </span>
        );
    }
    return <span className="h-[22px] w-[22px] shrink-0 rounded-full border-2 border-dashed border-slate-300 dark:border-slate-600" aria-hidden="true" />;
}

function Line({ muted, children }: { muted?: boolean; children: ReactNode }) {
    return (
        <span className={cn("text-[14.5px] font-bold leading-[22px]", muted ? "text-slate-400 dark:text-slate-500" : "text-foreground")}>
            {children}
        </span>
    );
}

function Who({ children }: { children: ReactNode }) {
    return (
        <span className="font-medium text-muted">
            {" · "}
            <bdi>{children}</bdi>
        </span>
    );
}

function titleOf(purpose: WaMessage["purpose"], view: WaView, text: WaText, auto: WaAutoSend | null, bot: boolean): string {
    // The shop's discount percent is known only for the automatic discount.
    if (purpose === "discount" && bot && auto) return text.stepLabel("discount", view.discountPercent);
    return text.title(purpose);
}

function MessageLine({ m, view, auto, text }: { m: WaMessage; view: WaView; auto: WaAutoSend | null; text: WaText }) {
    return (
        <>
            <Line>
                {titleOf(m.purpose, view, text, auto, m.sender.kind === "bot")}
                <Who>{text.senderName(m.sender)}</Who>
            </Line>
            {m.state === "failed" && <span className="text-[12.5px] font-semibold text-amber-700 dark:text-amber-400">{text.failure(m.failure)}</span>}
        </>
    );
}

/** How far the message got, in one quiet word; the exact times sit in the tooltip. Never "not read": receipts can be off. */
function MessageState({ m, text, now }: { m: WaMessage; text: WaText; now: number }) {
    if (m.via === "phone") {
        return (
            <span className="inline-flex items-center gap-1 font-semibold text-muted">
                <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                {text.t("orders.wa.state.phone")}
            </span>
        );
    }
    if (m.state === "failed") {
        return (
            <span className="inline-flex items-center gap-1 font-bold text-amber-700 dark:text-amber-400">
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                {text.t("orders.wa.state.failed")}
            </span>
        );
    }
    if (m.readAt) {
        return (
            <span className="inline-flex items-center gap-1 font-bold text-blue-600 dark:text-blue-400" title={text.t("orders.wa.chip.read", { time: text.when(m.readAt, now) })}>
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {text.t("orders.wa.state.read")}
            </span>
        );
    }
    if (m.deliveredAt) {
        return (
            <span
                className="inline-flex items-center gap-1 font-semibold text-muted"
                title={`${text.t("orders.wa.chip.delivered", { time: text.when(m.deliveredAt, now) })}\n${text.t("orders.wa.panel.readNote")}`}
            >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {text.t("orders.wa.state.delivered")}
            </span>
        );
    }
    return (
        <span className="inline-flex items-center gap-1 font-semibold text-muted">
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            {text.t("orders.wa.state.sent")}
        </span>
    );
}

function ReplyLine({ r, text }: { r: WaReply; text: WaText }) {
    return (
        <>
            <Line>{r.text ? text.t("orders.wa.reply.wrote") : text.t("orders.wa.reply.pressed", { button: r.button ?? "" })}</Line>
            {r.text && (
                <span className="whitespace-pre-wrap break-words rounded-xl border border-green-100 bg-green-50 px-2.5 py-1.5 text-[13.5px] text-foreground dark:border-green-500/20 dark:bg-green-500/10">
                    <bdi>{r.text}</bdi>
                </span>
            )}
        </>
    );
}
