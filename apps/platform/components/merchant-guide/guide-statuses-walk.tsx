"use client";

import { useState } from "react";
import { motion, useIsPresent } from "framer-motion";
import { ChevronLeft, ChevronRight, Compass, Minus } from "lucide-react";
import { useModalFocus } from "@scheniders/ui/focus-return";
import { EASE_MOVE, EASE_OUT } from "@scheniders/ui/motion";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { FIRST_ORDER_PLACES, FIRST_ORDER_STOPS, ORDER_WALK } from "@/lib/merchant-guide/first-order";
import { lineText, type GuideLocale } from "@/lib/merchant-guide/script";
import { GuideCaption } from "./guide-caption";
import { GuideSoundButton } from "./guide-sound-button";
import { ParcelClimb } from "./parcel-climb";
import { INK } from "./parcel-stage";
import { useGuideVoice } from "./use-guide-voice";
import { useTargetBox } from "./use-target-rect";

const PLACE = FIRST_ORDER_PLACES.statuses;
const LAST = ORDER_WALK.length - 1;

/**
 * «What each status means», over the whole screen (Ali, 25 Dec: "larger and
 * fill the screen more"). It opens out of the status tabs on the Orders page
 * and goes back into them when it ends, so the merchant sees where these
 * stages live. Render it inside AnimatePresence.
 */
export function GuideStatusesWalk({
    start,
    locale,
    soundOn,
    onToggleSound,
    onMinimize,
    onEnd,
}: {
    /** The stage it opens on. */
    start: number;
    locale: GuideLocale;
    soundOn: boolean;
    onToggleSound: () => void;
    /** Put away for now, at this stage. */
    onMinimize: (stop: number) => void;
    /** Walked to the end, or skipped. */
    onEnd: () => void;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const modalRef = useModalFocus<HTMLElement>(useIsPresent());
    const [stop, setStop] = useState(start);
    const walking = stop < LAST;
    const voice = useGuideVoice(PLACE.line, lineText(PLACE.line, locale), locale, soundOn);
    const tabs = useTargetBox(PLACE.selector);
    const heading = `${t("guide.phase.firstOrder")} · ${t(PLACE.labelKey)} · ${t("guide.progress", { done: 1, total: FIRST_ORDER_STOPS.length })}`;

    return (
        <motion.section
            ref={modalRef}
            role="dialog"
            aria-modal="true"
            aria-label={heading}
            data-testid="merchant-guide-statuses"
            initial={{ opacity: 0, scale: 0.2 }}
            animate={{ opacity: 1, scale: 1, transition: { duration: 0.6, ease: EASE_OUT, opacity: { duration: 0.2 } } }}
            exit={{ opacity: 0, scale: 0.12, pointerEvents: "none", transition: { duration: 0.45, ease: EASE_MOVE, opacity: { duration: 0.2, delay: 0.25 } } }}
            className="fixed inset-0 z-[60] overflow-hidden text-white [--bar:172px] [--edge:20px] [--sky:96px] md:[--bar:104px] md:[--edge:44px] md:[--sky:20px] md:portrait:[--sky:120px]"
            style={{ background: INK, transformOrigin: tabs ? `${tabs.left + tabs.width / 2}px ${tabs.top + tabs.height / 2}px` : "50% 18%" }}
        >
            <ParcelClimb stop={stop} onStop={setStop} />

            <div className="absolute inset-x-(--edge) top-4 flex items-start justify-between gap-3 md:top-6">
                <span dir={dir} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[#1d1715] px-4 py-2 text-xs font-semibold text-white/85 md:text-sm">
                    <Compass className="h-4 w-4 shrink-0 text-[var(--nav-accent)]" aria-hidden="true" />
                    {heading}
                </span>
                <div className="flex h-10 shrink-0 items-center gap-1 rounded-full bg-[#1d1715] px-1.5">
                    <GuideSoundButton soundOn={soundOn} speaking={voice.speaking} onToggle={onToggleSound} />
                    <button
                        type="button"
                        onClick={() => onMinimize(stop)}
                        aria-label={t("guide.minimize")}
                        title={t("guide.minimize")}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                        <Minus className="h-4 w-4" aria-hidden="true" />
                    </button>
                </div>
            </div>

            <div className="absolute inset-x-0 bottom-0 flex h-(--bar) flex-col justify-center gap-3 px-(--edge) pb-3 md:flex-row md:items-center md:justify-between md:gap-8">
                <GuideCaption voice={voice} className="max-w-[640px] text-balance text-base font-semibold md:text-lg xl:text-xl" />
                <div className="flex shrink-0 items-center justify-end gap-3">
                    {walking && (
                        <button
                            type="button"
                            onClick={onEnd}
                            data-testid="merchant-guide-later"
                            className="inline-flex h-12 items-center rounded-full px-3 text-sm text-white/65 underline decoration-white/30 underline-offset-4 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                        >
                            <span dir={dir}>{t("guide.intro.skip")}</span>
                        </button>
                    )}
                    {stop > 0 && (
                        <button
                            type="button"
                            onClick={() => setStop(stop - 1)}
                            aria-label={t("guide.back")}
                            title={t("guide.back")}
                            className="inline-flex h-14 w-14 items-center justify-center rounded-full border border-white/30 text-white hover:border-white/60 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                        >
                            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={walking ? () => setStop(stop + 1) : onEnd}
                        data-testid="merchant-guide-next"
                        className="inline-flex h-14 items-center gap-2 whitespace-nowrap rounded-full bg-[#E5243B] pe-4 ps-6 text-base md:pe-5 md:ps-8 md:text-lg font-bold text-white shadow-[0_10px_28px_-10px_rgba(229,36,59,0.9)] hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                        <span dir={dir}>{walking ? t(`guide.fo.walk.${ORDER_WALK[stop]}.go`) : t("guide.next")}</span>
                        <ChevronRight className="h-5 w-5" aria-hidden="true" />
                    </button>
                </div>
            </div>
        </motion.section>
    );
}
