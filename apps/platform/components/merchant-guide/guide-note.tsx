"use client";

import { useLayoutEffect, useRef } from "react";
import { Check } from "lucide-react";
import { FilmClip, FilmFinish } from "@/components/first-run/film";
import { useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { lineText, type GuideLineId, type GuideLocale } from "@/lib/merchant-guide/script";
import { GuideCaption } from "./guide-caption";
import { GUIDE_ROOM } from "./guide-room";
import { GuideSoundButton } from "./guide-sound-button";
import { useGuidePillBottom } from "./guide-setup-store";
import { useGuideVoice } from "./use-guide-voice";
import { usePageWindowOpen } from "./use-page-window";

/** Free space kept between the page's last row and the note. */
const ROOM_GAP = 16;

/** A small card docked beside the pill: an offer, a finish or an end note, with one or two buttons. */
export function GuideNote({
    line,
    title,
    body,
    film,
    locale,
    soundOn,
    onToggleSound,
    pillLeft,
    primary,
    secondary,
    testId = "merchant-guide-first-order",
}: {
    line: GuideLineId;
    title: string;
    body?: string;
    /** A short scene across the top of the card (public/onboarding/<film>.mp4): each tour's offer has its own. */
    film?: string;
    locale: GuideLocale;
    soundOn: boolean;
    onToggleSound: () => void;
    pillLeft: number;
    primary: { label: string; onClick: () => void; busy?: boolean };
    secondary?: { label: string; onClick: () => void };
    testId?: string;
}) {
    const dir = useTextDir();
    const bottom = useGuidePillBottom();
    const voice = useGuideVoice(line, lineText(line, locale), locale, soundOn);
    // A window the page opened over itself gets the whole screen (use-page-window.ts).
    const aside = usePageWindowOpen(null);
    const ref = useRef<HTMLDivElement>(null);
    const room = useRef<HTMLDivElement>(null);
    // In-flow room under the page as tall as the note, so the page's last row
    // scrolls clear of it (new-merchant test, 29 Nov: it sat on the first order).
    // Measured after every render, as the caption fills in, and on resize.
    useLayoutEffect(() => {
        const note = ref.current;
        const spacer = room.current;
        // Stepped aside, the note keeps its room: dropping it under an open
        // window would shift the page, and the last row back under the note.
        if (!note || !spacer || aside) return;
        const fit = (): void => {
            spacer.style.height = `${note.offsetHeight + bottom + ROOM_GAP}px`;
        };
        fit();
        window.addEventListener("resize", fit);
        return () => window.removeEventListener("resize", fit);
    });
    return (
        <>
            <div ref={room} aria-hidden="true" className={GUIDE_ROOM} data-testid={`${testId}-room`} />
            <div
                ref={ref}
                role="dialog"
                aria-label={title}
                data-testid={testId}
                style={{ left: pillLeft, bottom }}
                className={cn(
                    "merchant-guide-card fixed z-[46] grid w-[min(380px,calc(100vw-32px))] gap-3 rounded-2xl bg-neutral-900 p-4 text-white shadow-[0_18px_40px_-16px_rgba(0,0,0,0.6)] dark:ring-1 dark:ring-white/10",
                    aside && "hidden",
                )}
            >
                {film && (
                    // Edge to edge over the card's top; it plays once and holds its last frame, which is the
                    // lit one, and that frame stands in when motion is off. The band looks a little above the
                    // middle of the frame, where the scenes keep their faces.
                    <div aria-hidden="true" className="relative -mx-4 -mt-4 h-[148px] overflow-hidden rounded-t-2xl bg-[#0b0907]" data-testid={`${testId}-film`}>
                        <FilmClip name={film} active still="end" className="object-[50%_30%]" />
                        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,transparent_55%,rgba(23,23,23,0.85)_100%)]" />
                        <FilmFinish vignette={false} />
                    </div>
                )}
                <div className="flex items-center justify-between gap-2">
                    <span dir={dir} className="inline-flex items-center gap-2 text-sm font-bold">
                        <span className="grid h-7 w-7 place-items-center rounded-full bg-[#E5243B] text-white">
                            <Check className="h-4 w-4" aria-hidden="true" />
                        </span>
                        {title}
                    </span>
                    <GuideSoundButton soundOn={soundOn} speaking={voice.speaking} onToggle={onToggleSound} />
                </div>
                <GuideCaption voice={voice} className="text-[15px] font-semibold" />
                {body && (
                    <p dir={dir} className="text-xs leading-relaxed text-neutral-400">
                        {body}
                    </p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={primary.onClick}
                        disabled={primary.busy}
                        data-testid={`${testId}-go`}
                        className="inline-flex h-9 items-center rounded-full bg-[#E5243B] px-5 text-sm font-bold text-white hover:opacity-90 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                        {primary.label}
                    </button>
                    {secondary && (
                        <button
                            type="button"
                            onClick={secondary.onClick}
                            className="inline-flex h-9 items-center rounded-full border border-white/20 px-4 text-sm text-neutral-200 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5243B]"
                        >
                            {secondary.label}
                        </button>
                    )}
                </div>
            </div>
        </>
    );
}
