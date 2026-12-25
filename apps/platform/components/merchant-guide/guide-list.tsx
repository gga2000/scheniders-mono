"use client";

// «دليلك» — the guide's home after the basics (the side bar, or the corner where there is none): the optional
// phases with their minutes and ticks. Picking one starts it on its page.

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Check, ChevronRight, Compass, EyeOff, Flame, X } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { GuideRing } from "./guide-ring";
import { useGuidePillBottom, useGuideSetup } from "./guide-setup-store";
import { GuideSideButton } from "./guide-side-button";

export interface GuideListItem {
    id: string;
    labelKey: string;
    minutes: number;
    done: boolean;
}

/** Kept free between the list and the window's edges. */
const EDGE = 16;

export function GuideList({
    items,
    left,
    onPick,
    onHide,
    header,
    streak = 0,
}: {
    items: readonly GuideListItem[];
    left: number;
    onPick: (id: string) => void;
    onHide: () => void;
    /** Sits above the phases: today's step, and what Fermi has given back so far. */
    header?: (close: () => void) => ReactNode;
    /** Days in a row with a step done, through the trial; shown from two up. */
    streak?: number;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [open, setOpen] = useState(false);
    const bottom = useGuidePillBottom();
    const inSideBar = useGuideSetup((s) => s.sideSlot !== null);
    const ref = useRef<HTMLDivElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    /** Beside the side bar: how far the list reaches under its button, and its tallest. */
    const [place, setPlace] = useState({ lower: 0, tallest: 0 });
    const done = items.filter((i) => i.done).length;

    // The list grows up from its button. On a short window that is not room
    // enough for the last phases, so it also goes under the button.
    useLayoutEffect(() => {
        const panel = panelRef.current;
        if (!open || !inSideBar || !panel || !ref.current) return;
        const { bottom: button } = ref.current.getBoundingClientRect();
        const under = Math.max(0, window.innerHeight - EDGE - button);
        const lower = Math.min(under, Math.max(0, panel.scrollHeight - (button - EDGE)));
        setPlace({ lower, tallest: button + lower - EDGE });
    }, [open, inSideBar]);

    useEffect(() => {
        if (!open) return;
        const close = (e: MouseEvent): void => {
            if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
        };
        document.addEventListener("mousedown", close);
        return () => document.removeEventListener("mousedown", close);
    }, [open]);

    const panel = (
        <div
            ref={panelRef}
            role="dialog"
            aria-label={t("guide.name")}
            style={inSideBar && place.tallest > 0 ? { bottom: -place.lower, maxHeight: place.tallest } : undefined}
            className={cn(
                "merchant-guide-card absolute grid max-h-[calc(100dvh-200px)] w-[min(340px,calc(100vw-32px))] gap-1 overflow-y-auto overscroll-contain rounded-2xl bg-neutral-900 p-3 text-white shadow-[0_18px_40px_-16px_rgba(0,0,0,0.6)] dark:ring-1 dark:ring-white/10",
                inSideBar ? "bottom-0 left-[calc(100%+24px)]" : "bottom-[calc(100%+10px)] left-0",
            )}
        >
            <div className="flex items-center justify-between px-1 pb-1">
                <span dir={dir} className="text-sm font-bold">
                    {t("guide.name")}
                </span>
                <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label={t("guide.fo.close")}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full text-neutral-400 hover:bg-white/10 hover:text-white"
                >
                    <X className="h-4 w-4" aria-hidden="true" />
                </button>
            </div>
            {header?.(() => setOpen(false))}
            {items.map((item) => (
                <button
                    key={item.id}
                    type="button"
                    data-testid={`merchant-guide-list-${item.id}`}
                    onClick={() => {
                        setOpen(false);
                        onPick(item.id);
                    }}
                    className="flex items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5243B]"
                >
                    <span
                        className={cn(
                            "grid h-6 w-6 shrink-0 place-items-center rounded-full border",
                            item.done ? "border-[#E5243B] bg-[#E5243B] text-white" : "border-white/25",
                        )}
                    >
                        {item.done && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                    </span>
                    <span dir={dir} className="flex-1 text-sm font-semibold">
                        {t(item.labelKey)}
                    </span>
                    <span dir={dir} className="text-xs tabular-nums text-neutral-400">{t("guide.list.minutes", { count: item.minutes })}</span>
                    <ChevronRight className="h-4 w-4 text-neutral-500" aria-hidden="true" />
                </button>
            ))}
            <button
                type="button"
                onClick={onHide}
                className="mt-1 inline-flex items-center gap-1.5 justify-self-start rounded-full px-2 py-1.5 text-xs text-neutral-400 hover:text-white"
            >
                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span dir={dir}>{t("guide.list.hide")}</span>
            </button>
        </div>
    );

    if (inSideBar) {
        return (
            <GuideSideButton label={t("guide.name")} done={done} total={items.length} streak={streak} onClick={() => setOpen((v) => !v)} expanded={open} testId="merchant-guide-list" boxRef={ref}>
                {open && panel}
            </GuideSideButton>
        );
    }

    return (
        <div ref={ref} className="fixed z-[46]" style={{ left, bottom }} data-testid="merchant-guide-list">
            {open && panel}
            <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                aria-expanded={open}
                className="inline-flex h-11 items-center gap-2.5 rounded-full bg-neutral-900 px-4 text-sm text-white shadow-[0_10px_30px_-12px_rgba(0,0,0,0.6)] dark:ring-1 dark:ring-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5243B]"
            >
                <GuideRing done={done} total={items.length} />
                <span dir={dir}>
                    {t("guide.name")} · {t("guide.progressDone", { done, total: items.length })}
                </span>
                {streak > 1 && (
                    <span className="inline-flex items-center gap-1 font-bold tabular-nums text-[#ffd29a]" title={`${streak} ${t("guide.day.streak")}`} data-testid="merchant-guide-streak">
                        <Flame className="h-4 w-4" aria-hidden="true" />
                        {streak}
                    </span>
                )}
                <Compass className="h-4 w-4 text-[var(--nav-accent)]" aria-hidden="true" />
            </button>
        </div>
    );
}
