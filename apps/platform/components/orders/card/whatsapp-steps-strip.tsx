"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Bot, Check, MessageSquareText, PhoneCall, Send, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@scheniders/ui/popover";
import { useTenantMembers } from "@/hooks/chat/use-tenant-members";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useOrderWhatsApp } from "@/hooks/use-order-whatsapp";
import { readSetting, useSettings } from "@/hooks/use-settings";
import { buildWaView, stepDots, type StepDot, type WaAutoSend, type WaCaption, type WaLine, type WaSender, type WaView } from "@/lib/orders/whatsapp-steps";
import { cn } from "@/lib/utils";
import type { Order } from "@/types/order";
import { WaAvatar } from "./whatsapp-steps-avatar";
import { useWaText, type WaLead, type WaPeople } from "./whatsapp-steps-text";
import { WhatsAppStepsPanel } from "./whatsapp-steps-panel";

/** Re-render once a minute while the order waits, so "goes at 2:00" turns into "call them" on time. */
function useMinuteClock(active: boolean): number {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        if (!active) return;
        const id = setInterval(() => setNow(Date.now()), 60_000);
        return () => clearInterval(id);
    }, [active]);
    return now;
}

/** The shop's automatic sending as the server reads it; null until the settings are in. */
function useAutoSend(): WaAutoSend | null | undefined {
    const { settings, loaded } = useSettings();
    return useMemo(() => {
        if (!loaded) return undefined;
        const value = readSetting(settings, "whatsapp_auto_send");
        if (!value.enabled) return null;
        return {
            enabled: true,
            reminders: value.reminder_enabled,
            reminderDelayHours: value.reminder_delay_hours,
            discounts: value.discount_enabled,
            discountDelayHours: value.discount_delay_hours,
            window: value.reminder_window,
            discountPercent: value.default_discount_percent,
        };
    }, [settings, loaded]);
}

function usePeople(order: Order): WaPeople {
    const { data: members } = useTenantMembers();
    return useMemo(() => {
        const byId = new Map((members ?? []).map((m) => [m.user_id, { name: m.display_name, avatar: m.avatar_url }]));
        const stampName = order.last_followup_by_name?.trim() || null;
        const stampAvatar = order.last_followup_by_avatar && order.last_followup_by_avatar !== "bot" ? order.last_followup_by_avatar : null;
        return {
            of(sender: WaSender) {
                if (sender.kind === "bot") return null;
                if (sender.userId) return byId.get(sender.userId) ?? { name: null, avatar: null };
                return { name: sender.name, avatar: sender.name && sender.name === stampName ? stampAvatar : null };
            },
        };
    }, [members, order.last_followup_by_name, order.last_followup_by_avatar]);
}

/** The three step dots (Ali 12-07): sent, the one the customer said yes / no after, failed, coming, not needed. */
const DOT: Record<StepDot, string> = {
    sent: "bg-stone-400 dark:bg-stone-500",
    yes: "bg-green-600 ring-[3px] ring-green-100 dark:bg-green-400 dark:ring-green-500/20",
    no: "bg-rose-600 ring-[3px] ring-rose-100 dark:bg-rose-400 dark:ring-rose-500/20",
    fail: "bg-amber-600 ring-[3px] ring-amber-100 dark:bg-amber-400 dark:ring-amber-500/20",
    next: "border-[1.5px] border-dashed border-slate-400 dark:border-slate-500",
    off: "bg-stone-300 dark:bg-white/15",
};

/** Docked: the bottom row of the buttons' grey tray. Otherwise its own quiet box under the buttons. */
const ROW_DOCKED = "rounded-b-[15px] border-t border-black/[0.06] px-2.5 hover:bg-black/[0.035] dark:border-white/5 dark:hover:bg-white/5";
const ROW_BOX = "rounded-[10px] border border-[var(--card-border)] bg-[var(--background)] px-2 hover:border-stone-300 dark:bg-white/5 dark:hover:border-white/20";

/**
 * Under the order buttons: what WhatsApp did for this order, on one line
 * (Ali 12-06 concept A «خطوات», 12-07 «صينية وحدة»): what happened and what
 * comes next, then three dots for the confirmation, reminder and discount.
 * Docked buttons hold it as the bottom row of their tray. A click lists every
 * message: who sent it, when it went, arrived and was read, and what the
 * customer pressed or wrote.
 */
export function WhatsAppStepsStrip({ order, docked, onOpenHistory }: { order: Order; docked: boolean; onOpenHistory: () => void }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const live = order.status === "new" || order.status === "contacted";
    const now = useMinuteClock(live);
    const auto = useAutoSend();
    const { data } = useOrderWhatsApp(order);
    const people = usePeople(order);
    const text = useWaText(people);
    const [open, setOpen] = useState(false);

    const view: WaView | null = useMemo(() => {
        // Wait for the settings: without them a shop that sends automatically
        // would read as one that sends by hand for a moment.
        if (!data || auto === undefined) return null;
        return buildWaView({ order, rows: data.rows, changes: data.changes, auto, now: new Date(now) });
    }, [data, auto, order, now]);

    if (!view || auto === undefined) return null;
    const { strip } = view;

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <button
                    type="button"
                    dir={dir}
                    onClick={(e) => e.stopPropagation()}
                    aria-label={t("orders.wa.panel.open")}
                    data-testid="whatsapp-steps"
                    data-mode={strip.mode}
                    className={cn("flex h-[30px] w-0 min-w-full items-center gap-1.5 text-start transition-colors", docked ? ROW_DOCKED : ROW_BOX)}
                >
                    {strip.mode === "running" ? (
                        <CaptionRow caption={strip.caption} text={text} now={now} />
                    ) : (
                        strip.line && <DoneRow line={strip.line} text={text} now={now} />
                    )}
                    <Dots dots={stepDots(view)} />
                </button>
            </PopoverTrigger>
            <PopoverContent
                align="end"
                sideOffset={8}
                collisionPadding={16}
                onClick={(e) => e.stopPropagation()}
                // Radix moves focus into the box on open and back to the strip on close; the
                // app's yellow focus outline then lit the X and the strip after a mouse click
                // (Ali 12-07). Focus stays where the person left it instead.
                onOpenAutoFocus={(e) => e.preventDefault()}
                onCloseAutoFocus={(e) => e.preventDefault()}
                className="z-[9999] w-[380px] overflow-hidden rounded-2xl border-(--card-border) bg-[var(--card)] p-0 shadow-xl dark:bg-gray-900"
            >
                <WhatsAppStepsPanel
                    order={order}
                    view={view}
                    auto={auto}
                    text={text}
                    now={now}
                    onClose={() => setOpen(false)}
                    onOpenHistory={() => {
                        setOpen(false);
                        onOpenHistory();
                    }}
                />
            </PopoverContent>
        </Popover>
    );
}

type WaText = ReturnType<typeof useWaText>;

function CaptionRow({ caption, text, now }: { caption: WaCaption | null; text: WaText; now: number }) {
    const { line, tone, lead, sender } = caption ? text.caption(caption, now) : { line: text.t("orders.wa.hero.waiting"), tone: "calm" as const, lead: "bot" as const, sender: null };
    return (
        <span className={cn("flex min-w-0 flex-1 items-center gap-1.5 text-[12px] font-bold", tone === "warn" ? "text-amber-700 dark:text-amber-400" : "text-foreground/80")}>
            <Lead lead={lead} sender={sender} text={text} />
            <span className="min-w-0 flex-1 truncate" title={line}>
                {line}
            </span>
        </span>
    );
}

function Dots({ dots }: { dots: StepDot[] }) {
    return (
        <span className="flex shrink-0 items-center gap-[7px] ps-1" data-dots={dots.join(" ")} aria-hidden="true">
            {dots.map((d, i) => (
                <span key={i} className={cn("box-border h-[7px] w-[7px] rounded-full", DOT[d])} />
            ))}
        </span>
    );
}

function DoneRow({ line, text, now }: { line: WaLine; text: WaText; now: number }) {
    const { head, tail, tone } = text.line(line, now);
    const words = `${head} · ${tail}`;
    const Icon = tone === "ok" ? Check : tone === "no" ? X : tone === "warn" ? AlertTriangle : MessageSquareText;
    return (
        <>
            <span
                className={cn(
                    "flex h-4 w-4 shrink-0 items-center justify-center rounded-full",
                    tone === "ok" && "bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-300",
                    tone === "no" && "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
                    tone === "warn" && "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
                    tone === "info" && "bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300",
                )}
            >
                <Icon className="h-2.5 w-2.5" strokeWidth={3} aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1 truncate text-[12px] font-bold text-foreground/80" title={words}>
                {head}
                <span className="font-medium text-muted"> · {tail}</span>
            </span>
        </>
    );
}

function Lead({ lead, sender, text }: { lead: WaLead; sender: WaSender | null; text: WaText }) {
    if (lead === "person" && sender) return <WaAvatar sender={sender} people={text.people} size="sm" />;
    const Icon = lead === "bot" ? Bot : lead === "call" ? PhoneCall : lead === "text" ? MessageSquareText : lead === "due" ? Send : AlertTriangle;
    return (
        <span
            className={cn(
                "flex h-4 w-4 shrink-0 items-center justify-center rounded-full",
                lead === "bot" ? "bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300" : "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
            )}
        >
            <Icon className="h-2.5 w-2.5" strokeWidth={2.4} aria-hidden="true" />
        </span>
    );
}
