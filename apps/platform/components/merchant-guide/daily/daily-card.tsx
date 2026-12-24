"use client";

import "@/components/first-run/first-run.css";
import { useEffect, useRef, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { balooArabic } from "@/app/fonts/baloo";
import { FilmClip, FilmFinish, useReducedMotion } from "@/components/first-run/film";
import { ExampleOrders } from "@/components/first-run/scenes/example-orders";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { DailyStep, DailyView } from "@/lib/merchant-guide/daily";
import { cn } from "@/lib/utils";
import { DISPLAY } from "../intro/intro-parts";
import { DailyAsk } from "./daily-ask";
import { DailyChain } from "./daily-chain";
import { DailyMoment } from "./daily-moment";
import { DailyProducts } from "./daily-products";
import { DailyRing } from "./daily-ring";
import { DailyShare } from "./daily-share";
import type { DailyCardShown } from "./use-daily-steps";

/** Each step's own scene (public/onboarding), dark on the left where the words stand and lit by its last frame. */
const FILM: Record<DailyStep, string> = {
    open: "day-open",
    order: "day-order",
    products: "day-products",
    delivery: "day-delivery",
    share: "day-share",
    ring: "day-ring",
    look: "day-look",
};
/** A finished step: the street's lights come on, row after row. All seven: the shop itself opens. */
const MOMENT_FILM = "day-done";
/** Where a phone's narrow frame looks in each scene, so its subject is never cut out. */
const PHONE_FOCUS: Record<string, string> = {
    "day-open": "max-sm:object-[78%_50%]",
    "day-order": "max-sm:object-[42%_50%]",
    "day-products": "max-sm:object-[52%_50%]",
    "day-delivery": "max-sm:object-[72%_50%]",
    "day-share": "max-sm:object-[72%_50%]",
    "day-ring": "max-sm:object-[34%_50%]",
    "day-look": "max-sm:object-[72%_50%]",
};

/**
 * The day's step, over the page: one scene of the film, one line, one
 * button (Ali: show, near zero words). Once the step is done the same card
 * turns into its moment: the light comes on and the days in a row grow.
 */
export function DailyCard({
    card,
    view,
    photos,
    slug,
    tenantId,
    orders,
    starting,
    onGo,
    onLater,
    onShared,
    onRung,
    onMore,
    onClose,
}: {
    card: DailyCardShown;
    view: DailyView;
    photos: readonly string[];
    slug: string;
    tenantId: string;
    orders: number;
    /** The practice orders are being made. */
    starting: boolean;
    onGo: (step: DailyStep) => void;
    onLater: (step: DailyStep) => void;
    onShared: () => void;
    onRung: () => void;
    onMore: () => void;
    onClose: () => void;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const reduced = useReducedMotion();
    const { kind, step } = card;
    const asking = kind === "ask";
    const film = asking ? FILM[step] : view.next ? MOMENT_FILM : FILM.open;
    const scene = `${kind}-${step}`;

    useEffect(() => {
        const leave = (e: KeyboardEvent): void => {
            if (e.key !== "Escape") return;
            if (asking) onLater(step);
            else onClose();
        };
        window.addEventListener("keydown", leave);
        return () => window.removeEventListener("keydown", leave);
    }, [asking, step, onLater, onClose]);

    // The card is a dialog: focus moves onto it, and back to the page's own when it goes.
    const frame = useRef<HTMLElement>(null);
    useEffect(() => {
        const before = document.activeElement;
        frame.current?.focus({ preventScroll: true });
        return () => {
            if (before instanceof HTMLElement) before.focus({ preventScroll: true });
        };
    }, []);

    const later = (): void => onLater(step);
    const ask = (): ReactNode => {
        const go = { label: t("guide.fo.start"), onClick: () => onGo(step), busy: starting };
        switch (step) {
            case "share":
                return <DailyShare slug={slug} tenantId={tenantId} onShared={onShared} onLater={later} />;
            case "ring":
                return <DailyRing onRung={onRung} onLater={later} />;
            case "order":
                return (
                    <DailyAsk
                        step={step}
                        main={go}
                        onLater={later}
                        art={
                            <motion.div
                                initial={{ opacity: 0, y: 90, scale: 0.94 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                transition={{ delay: reduced ? 0 : 1.5, duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
                                className="absolute inset-x-11 top-24 max-lg:hidden"
                            >
                                {/* Drawn as wide as on a computer's Orders page, then sized to the frame, so no button is cut. */}
                                <div className="w-[1190px] origin-top-left scale-[0.8] [&_.fr-drop]:animate-none!">
                                    <ExampleOrders count={1} />
                                </div>
                            </motion.div>
                        }
                    />
                );
            case "products":
                return (
                    <DailyAsk step={step} main={go} onLater={later}>
                        <DailyProducts photos={photos} />
                    </DailyAsk>
                );
            default:
                return <DailyAsk step={step} main={go} onLater={later} />;
        }
    };

    return (
        <motion.div
            className={cn(balooArabic.variable, "merchant-guide-card fixed inset-0 z-[60] grid place-items-center bg-[#0b0907]/65 p-4 backdrop-blur-md")}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.25 } }}
            transition={{ duration: 0.4 }}
            data-testid="daily-card"
        >
            <motion.section
                ref={frame}
                tabIndex={-1}
                role="dialog"
                aria-modal="true"
                aria-labelledby="daily-card-title"
                initial={{ y: 48, scale: 0.95 }}
                animate={{ y: 0, scale: 1 }}
                exit={{ y: 20, scale: 0.98, transition: { duration: 0.25 } }}
                transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                className="relative h-[min(620px,calc(100dvh-32px))] w-full max-w-[1040px] overflow-hidden rounded-[36px]! bg-[#0b0907] outline-none! text-[#F4EFE9] shadow-[0_60px_140px_-40px_rgba(0,0,0,0.95),inset_0_0_0_1px_rgba(255,255,255,0.08)]"
            >
                <AnimatePresence initial={false}>
                    <motion.div
                        key={film}
                        aria-hidden="true"
                        className="absolute inset-0"
                        initial={{ opacity: 0, scale: 1.03 }}
                        animate={{ opacity: 1, scale: reduced ? 1.03 : 1.1 }}
                        exit={{ opacity: 0 }}
                        transition={{ opacity: { duration: 0.8 }, scale: { duration: 12, ease: "easeOut" } }}
                    >
                        <FilmClip name={film} active still="end" className={PHONE_FOCUS[film]} />
                    </motion.div>
                </AnimatePresence>
                {/* Light for the words: dark where they stand, the picture open on the other side. */}
                <div
                    aria-hidden="true"
                    className={cn(
                        "pointer-events-none absolute inset-0",
                        asking
                            ? "bg-[linear-gradient(90deg,rgba(11,9,7,0.72)_0%,rgba(11,9,7,0.42)_34%,transparent_62%),linear-gradient(0deg,rgba(11,9,7,0.5)_0%,transparent_45%),linear-gradient(180deg,rgba(11,9,7,0.5)_0%,transparent_24%)]"
                            : "bg-[#0b0907]/45",
                    )}
                />
                <FilmFinish />
                {asking && (
                    <div className="absolute left-7 top-8 z-10 sm:left-11 sm:top-11">
                        <DailyChain steps={view.steps} next={step} />
                    </div>
                )}
                {asking && view.streak > 1 && (
                    // Reads in the merchant's direction: the number first, then its words (Ali, 16 Dec).
                    <p dir={dir} className={cn("absolute right-7 top-6 z-10 hidden items-baseline gap-2 text-base font-bold text-[#F4EFE9]/80 sm:right-11 sm:flex sm:top-9", DISPLAY)} data-testid="daily-card-streak">
                        <span className="text-2xl font-extrabold tabular-nums text-[#ffd29a]">{view.streak}</span>
                        {t("guide.day.streak")}
                    </p>
                )}
                <AnimatePresence mode="wait" initial={false}>
                    <motion.div key={scene} className="absolute inset-0" exit={{ opacity: 0, filter: "blur(8px)" }} transition={{ duration: 0.35 }} data-testid={`daily-${scene}`}>
                        {asking ? ask() : <DailyMoment step={step} view={view} orders={orders} onMore={onMore} onClose={onClose} />}
                    </motion.div>
                </AnimatePresence>
            </motion.section>
        </motion.div>
    );
}
