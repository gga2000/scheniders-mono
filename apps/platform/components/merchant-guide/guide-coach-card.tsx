"use client";

import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { ArrowRight, Check, ChevronLeft, ChevronRight, Compass, Loader2, Minus, Sparkles } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { CARD_EDGE, cardSpot, freeArea, KEEP_CLEAR_ATTR, type CardSide } from "./card-spot";
import { GuideCaption } from "./guide-caption";
import { useGuidePillBottom } from "./guide-setup-store";
import { GUIDE_ROOM } from "./guide-room";
import { GuideSoundButton } from "./guide-sound-button";
import { GuideTrack, type GuideTrackStep } from "./guide-track";
import { GUIDE_GLIDE_MS, useGlide } from "./use-glide";
import type { GuideVoice } from "./use-guide-voice";
import { usePageWindowOpen } from "./use-page-window";
import { GUIDE_PHONE_MAX_WIDTH, usePhoneTyping } from "./use-phone-typing";
import type { TargetBox } from "./use-target-rect";

/** The pill's band under the card: the pill (44px) and a 16px gap. */
const PILL_BAND = 60;

/** Where the card is now, so the same element keeps its side while it scrolls. */
interface Placed {
    of: string | null;
    side: CardSide | "dock";
}

/**
 * Next to the element when there's room (card-spot.ts), clear of the pill's
 * band and of the desktop menu. On a phone there is no room beside anything,
 * so the card rests at the bottom above the pill and the light alone shows
 * the element.
 */
function placeCard(card: HTMLElement, box: TargetBox | null, dockLeft: number, pillBottom: number, now: Placed | null): Placed {
    const w = card.offsetWidth;
    const h = card.offsetHeight;
    const view = { width: window.innerWidth, height: window.innerHeight };
    const bottomBand = pillBottom + PILL_BAND;
    if (!box || view.width < GUIDE_PHONE_MAX_WIDTH) {
        card.style.left = `${Math.max(CARD_EDGE, Math.min(view.width - w - CARD_EDGE, dockLeft))}px`;
        card.style.top = `${Math.max(CARD_EDGE, view.height - bottomBand - h)}px`;
        return { of: null, side: "dock" };
    }
    const keepClear = Array.from(document.querySelectorAll(`[${KEEP_CLEAR_ATTR}]`), (el) => el.getBoundingClientRect());
    const keep = now && now.of === box.of && now.side !== "dock" ? now.side : null;
    const spot = cardSpot(box, { width: w, height: h }, freeArea(view, bottomBand, keepClear), keep);
    card.style.left = `${spot.left}px`;
    card.style.top = `${spot.top}px`;
    return { of: box.of, side: spot.side };
}

export interface GuideCoachCardProps {
    /** "The basics · 2 of 3" */
    heading: string;
    voice: GuideVoice;
    soundOn: boolean;
    onToggleSound: () => void;
    checkText: string;
    /** What this step gives the merchant, said before how to do it (Ali, 16 Dec: show the value at every step). */
    gain?: string;
    box: TargetBox | null;
    /** Where the card rests (beside the pill) when it has nothing to point at. */
    dockLeft: number;
    /** Position within a step that walks several fields (name, photo...). */
    part?: { index: number; count: number; onNext: () => void };
    /** The step or field before this one: «رجوع» with its word (Ali, 29 Nov). Null shows it switched off; left out, there is none. */
    onBack?: (() => void) | null;
    /** The phase's steps across the top; a finished one opens again on a tap. */
    track?: { steps: readonly GuideTrackStep[]; labels: boolean };
    /** Shown when the merchant isn't on the step's page or screen. */
    onGo?: () => void;
    /** «ودّيني هناك» was pressed and the page is on its way. */
    going?: boolean;
    /** A stop that only explains: the merchant moves on with this button. */
    next?: { label: string; onClick: () => void; busy?: boolean };
    /** A way to put the step off for now («بعدين» on the logo): a quiet link beside the button, or the button itself while the card waits. */
    later?: { label: string; onClick: () => void };
    /** What the card waits for when it has no button: the step to tick, or the merchant's click on the light. */
    waitingFor?: "step" | "click";
    /** The last resort when the thing to click can't be found: a small link that goes there. */
    onLost?: () => void;
    /** A finished step the merchant came back to. */
    done?: boolean;
    /** The light is on something in the sidebar, the phone menu or a sheet: the card sits above them too. */
    raised?: boolean;
    onMinimize: () => void;
    children?: ReactNode;
}

export function GuideCoachCard({
    heading,
    voice,
    soundOn,
    onToggleSound,
    checkText,
    gain,
    box,
    dockLeft,
    part,
    onBack,
    track,
    onGo,
    going = false,
    next,
    later,
    waitingFor = "step",
    onLost,
    done = false,
    raised = false,
    onMinimize,
    children,
}: GuideCoachCardProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const ref = useRef<HTMLDivElement>(null);
    const pillBottom = useGuidePillBottom();
    const typing = usePhoneTyping();
    // A window the page opened over itself gets the whole screen; the pill stays.
    const aside = usePageWindowOpen(box?.of ?? null);
    const hidden = typing || aside;
    // In-flow room under the page while the card rests at the bottom, so the
    // page's last row scrolls clear of it (the pill keeps its own room).
    const room = useRef<HTMLDivElement>(null);
    // Glides when the light moves to another element or the card docks; it
    // follows a scrolling element without lagging behind it.
    const glide = useGlide(box?.of ?? null);

    const placed = useRef<Placed | null>(null);
    const hopTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

    useLayoutEffect(() => {
        const card = ref.current;
        // Stepped aside, the card keeps its room: dropping it under an open
        // window would shift the page, and the last row back under the card.
        if (!card || hidden) return;
        const place = (): void => {
            const before = placed.current;
            const after = placeCard(card, box, dockLeft, pillBottom, before);
            placed.current = after;
            if (room.current) room.current.style.height = `${after.side === "dock" ? card.offsetHeight + PILL_BAND : 0}px`;
            // The same element ran out of room on its side: the card glides
            // across to the new side instead of jumping there.
            if (before && before.of === after.of && before.side !== after.side) {
                card.dataset.hop = "true";
                clearTimeout(hopTimer.current);
                hopTimer.current = setTimeout(() => delete card.dataset.hop, GUIDE_GLIDE_MS);
            }
        };
        place();
        window.addEventListener("resize", place);
        return () => window.removeEventListener("resize", place);
    });
    useEffect(() => () => clearTimeout(hopTimer.current), []);

    // The red bar of the step on the card fills as its fields are walked.
    const fill = part && part.count > 1 ? (part.index + 1) / part.count : 0;
    const primary = "inline-flex h-10 items-center gap-1.5 rounded-full bg-[#E5243B] text-sm font-bold text-white shadow-[0_6px_16px_-6px_rgba(229,36,59,0.7)] hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white";

    return (
        <>
            <div ref={room} aria-hidden="true" className={GUIDE_ROOM} data-testid="merchant-guide-room" />
            <div
                ref={ref}
                role="dialog"
                aria-live="polite"
                aria-label={heading}
                data-testid="merchant-guide-card"
                data-glide={glide ? "true" : undefined}
                className={cn(
                    "merchant-guide-card fixed grid w-[min(360px,calc(100vw-32px))] gap-3.5 rounded-[20px] bg-neutral-900 p-4 text-white shadow-[0_24px_48px_-20px_rgba(0,0,0,0.75)] ring-1 ring-white/10",
                    raised ? "z-[63]" : "z-[46]",
                    // Out of the keyboard's way while the merchant types on a phone,
                    // and out of a window the page opened.
                    hidden && "hidden",
                )}
            >
                <div className="flex items-center justify-between gap-2">
                    <span dir={dir} className="inline-flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-neutral-400">
                        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white/10" aria-hidden="true">
                            <Compass className="h-3.5 w-3.5 text-[var(--nav-accent)]" />
                        </span>
                        {heading}
                        {done && (
                            <span data-testid="merchant-guide-step-done" className="inline-flex items-center gap-1 rounded-full bg-[#E5243B]/15 px-2 py-0.5 font-bold text-[#FF5A6E]">
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                {t("guide.stepDone")}
                            </span>
                        )}
                    </span>
                    <div className="flex shrink-0 items-center gap-1">
                        <GuideSoundButton soundOn={soundOn} speaking={voice.speaking} onToggle={onToggleSound} />
                        <button
                            type="button"
                            onClick={onMinimize}
                            aria-label={t("guide.minimize")}
                            title={t("guide.minimize")}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-neutral-400 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5243B]"
                        >
                            <Minus className="h-4 w-4" aria-hidden="true" />
                        </button>
                    </div>
                </div>

                {track && <GuideTrack steps={track.steps} labels={track.labels} fill={fill} />}

                {gain && (
                    <div className="flex items-start gap-2 rounded-xl bg-[var(--nav-accent)] px-3 py-2 text-[13px] font-bold text-neutral-900" data-testid="merchant-guide-gain">
                        <Sparkles className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        <span dir={dir} className="flex-1 text-left">{gain}</span>
                    </div>
                )}

                <GuideCaption voice={voice} className="text-base font-semibold" />

                {children}

                <div className="flex items-start gap-2 border-t border-white/10 pt-3 text-xs text-neutral-400">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#E5243B]" aria-hidden="true" />
                    <span dir={dir} className="text-left">{checkText}</span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {onBack !== undefined && (
                        <button
                            type="button"
                            onClick={onBack ?? undefined}
                            disabled={onBack === null}
                            data-testid="merchant-guide-back"
                            className="inline-flex h-10 items-center gap-1 rounded-full border border-white/30 bg-white/5 pe-4 ps-2.5 text-sm font-semibold text-white hover:border-white/60 hover:bg-white/10 disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5243B]"
                        >
                            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                            <span dir={dir}>{t("guide.back")}</span>
                        </button>
                    )}
                    {part && part.count > 1 && !onGo && !next && (
                        <span className="text-xs tabular-nums text-neutral-500" data-testid="merchant-guide-part">
                            {part.index + 1}/{part.count}
                        </span>
                    )}
                    <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
                        {later && (next || onGo) && (
                            <button
                                type="button"
                                onClick={later.onClick}
                                data-testid="merchant-guide-later"
                                className="inline-flex h-10 items-center rounded-full px-2 text-xs text-neutral-400 underline decoration-white/30 underline-offset-4 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5243B]"
                            >
                                <span dir={dir}>{later.label}</span>
                            </button>
                        )}
                        {onGo ? (
                            <button
                                type="button"
                                onClick={onGo}
                                disabled={going}
                                aria-busy={going || undefined}
                                data-testid="merchant-guide-go"
                                className={cn(primary, "px-4 disabled:opacity-80")}
                            >
                                <span dir={dir}>{t("guide.takeMeThere")}</span>
                                {going ? (
                                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                                ) : (
                                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                                )}
                            </button>
                        ) : next ? (
                            <button
                                type="button"
                                onClick={next.onClick}
                                disabled={next.busy}
                                data-testid="merchant-guide-next"
                                className={cn(primary, "pe-3 ps-5 disabled:opacity-50")}
                            >
                                <span dir={dir}>{next.label}</span>
                                <ChevronRight className="h-4 w-4" aria-hidden="true" />
                            </button>
                        ) : part && part.count > 1 ? (
                            <button
                                type="button"
                                // The field being typed in keeps the focus: losing it moves the walk on by itself,
                                // and the click then skipped the next field (price went straight to save, past stock).
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={part.onNext}
                                disabled={part.index >= part.count - 1}
                                data-testid="merchant-guide-next"
                                className={cn(primary, "pe-3 ps-5 disabled:bg-white/10 disabled:text-neutral-500 disabled:shadow-none")}
                            >
                                <span dir={dir}>{t("guide.next")}</span>
                                <ChevronRight className="h-4 w-4" aria-hidden="true" />
                            </button>
                        ) : later ? (
                            <button
                                type="button"
                                onClick={later.onClick}
                                data-testid="merchant-guide-later"
                                className="inline-flex h-10 items-center rounded-full border border-white/20 px-4 text-sm hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5243B]"
                            >
                                <span dir={dir}>{later.label}</span>
                            </button>
                        ) : (
                            <span dir={dir} className="inline-flex items-center gap-2 text-xs text-neutral-400" data-testid="merchant-guide-waiting">
                                <span className="merchant-guide-waiting-dot" aria-hidden="true" />
                                {t(waitingFor === "click" ? "guide.route.waiting" : "guide.waiting")}
                            </span>
                        )}
                    </div>
                </div>
                {onLost && (
                    <div className="-mt-1 flex justify-end">
                        <button
                            type="button"
                            onClick={onLost}
                            data-testid="merchant-guide-lost"
                            className="text-xs text-neutral-400 underline-offset-2 hover:text-white hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5243B]"
                        >
                            <span dir={dir}>{t("guide.route.lost")}</span>
                        </button>
                    </div>
                )}
            </div>
        </>
    );
}
