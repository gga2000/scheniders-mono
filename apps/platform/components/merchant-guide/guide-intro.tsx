"use client";

import "@/components/first-run/first-run.css";
import { useModalFocus } from "@scheniders/ui/focus-return";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { balooArabic } from "@/app/fonts/baloo";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { ORDERS_BANDS, bandSaving, type OrdersBand } from "@/lib/merchant-guide/value";
import { DEFAULT_SHOP_FILM } from "@/lib/merchant-guide/intro-films";
import { cn } from "@/lib/utils";
import { FilmClip, FilmFinish, useCoversPageFilm, useReducedMotion } from "@/components/first-run/film";
import { DISPLAY, GOLD_TEXT, KineticTitle, MorningNotices, NightClock, OldDayClock, RisingApp, RoadTracker, useRunUp } from "./intro/intro-parts";

/**
 * The chapters of the film, in order, and how long each holds before the next begins.
 * Each clip plays at its own speed and to its end, then its last frame holds a moment
 * before the next fades in (Ali, 25 Dec: the clips take their time, never cut short,
 * never slowed). Clips: old, night and shop 6 s, road 7 s. Magic's 4 s clip ends in a
 * burst of light and the app rises out of it, so that chapter is the app's time.
 */
export const INTRO_CHAPTERS = [
    { id: "old", ms: 6600 },
    { id: "magic", ms: 8200 },
    { id: "night", ms: 6600 },
    { id: "shop", ms: 6600 },
    { id: "road", ms: 7600 },
    { id: "dusk", ms: 0 },
] as const;
export type IntroChapter = (typeof INTRO_CHAPTERS)[number]["id"];

/** When, into the magic chapter, the light gives way to the app (the clip ends in a burst of light). */
const MAGIC_REVEAL_MS = 2300;

/**
 * The first thing a new owner sees, before the app (Ali, 16 Dec: "show
 * them, don't tell them", and it must look like nothing they have used).
 * Fermi's own film plays full screen in six chapters: the old day at night,
 * the papers swirling into the phone and the app rising out of the light,
 * a customer ordering from the shop at two in the morning, the morning with
 * the night's orders waiting, the courier taking an order to the customer's
 * door, and the sunset, which asks their orders a day (optional) and answers
 * with the hours that come back.
 * One line each. It runs by itself like a story; «التالي» moves on sooner.
 */
export function GuideIntro({
    onContinue,
    initial,
    shopFilm = DEFAULT_SHOP_FILM,
}: {
    onContinue: (band: OrdersBand | null) => void;
    initial?: OrdersBand;
    /** The morning chapter's clip, the merchant's own kind of shop (shopFilmFor). */
    shopFilm?: string;
}) {
    const modalRef = useModalFocus<HTMLElement>(true);
    const { t } = useLanguage();
    const dir = useTextDir();
    const reduced = useReducedMotion();
    useCoversPageFilm();
    const [at, setAt] = useState(0);
    const [from, setFrom] = useState(0);
    const [band, setBand] = useState<OrdersBand | null>(initial ?? null);
    const [revealed, setRevealed] = useState(false);
    const chapter = INTRO_CHAPTERS[at] ?? INTRO_CHAPTERS[0];
    const last = at === INTRO_CHAPTERS.length - 1;
    // Nobody has answered yet when the old day plays: it is a middle shop's day.
    const oldMinutes = bandSaving(band ?? "10_30").oldMinutes;

    // Every chapter opens with the app not yet risen.
    const go = (to: number): void => {
        setRevealed(false);
        setFrom(at);
        setAt(Math.max(0, Math.min(to, INTRO_CHAPTERS.length - 1)));
    };

    // A chapter holds for its length, then the next begins, like a story.
    useEffect(() => {
        if (reduced || chapter.ms === 0) return;
        const id = window.setTimeout(() => {
            setRevealed(false);
            setFrom(at);
            setAt(Math.min(at + 1, INTRO_CHAPTERS.length - 1));
        }, chapter.ms);
        return () => window.clearTimeout(id);
    }, [at, chapter.ms, reduced]);

    // In the magic chapter the app rises when the light peaks.
    useEffect(() => {
        if (chapter.id !== "magic") return;
        const id = window.setTimeout(() => setRevealed(true), reduced ? 0 : MAGIC_REVEAL_MS);
        return () => window.clearTimeout(id);
    }, [chapter.id, reduced]);

    return (
        <div
            ref={modalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="merchant-guide-intro-title"
            // Its own colours in dark mode too: the Orders page under it repaints glass buttons (orders-dark.css).
            className={cn(balooArabic.variable, "own-colours fixed inset-0 z-[60] overflow-hidden bg-[#0b0907] text-[#F4EFE9]")}
            data-testid="merchant-guide-value"
        >
            {/* The film: the chapters around the current one stacked, the current one in front. A clip
                keeps its player while it fades out, so it holds its last frame instead of flashing back
                to its first. */}
            {INTRO_CHAPTERS.map((c, i) => (
                <motion.div
                    key={c.id}
                    aria-hidden="true"
                    className="absolute inset-0"
                    initial={false}
                    animate={{ opacity: i === at ? 1 : 0 }}
                    transition={{ duration: 1, ease: "easeInOut" }}
                >
                    {(Math.abs(i - at) <= 1 || i === from) && <ChapterFilm name={c.id === "shop" ? shopFilm : c.id} ms={c.ms} active={i === at} />}
                </motion.div>
            ))}

            {/* After the light, the frame dims and softens so the app can stand in front of it. */}
            <AnimatePresence>
                {chapter.id === "magic" && revealed && (
                    <motion.div
                        key="dim"
                        aria-hidden="true"
                        className="absolute inset-0 bg-[#0b0907]/55 backdrop-blur-[10px]"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.9 }}
                    />
                )}
                {chapter.id === "magic" && revealed && !reduced && (
                    <motion.div
                        key="flash"
                        aria-hidden="true"
                        className="absolute inset-0 bg-[radial-gradient(circle_at_50%_70%,#fff7e6,rgba(255,210,154,0.6)_40%,transparent_75%)]"
                        initial={{ opacity: 0.95 }}
                        animate={{ opacity: 0 }}
                        transition={{ duration: 1.1, ease: "easeOut" }}
                    />
                )}
            </AnimatePresence>

            {/* Light for the words: dark at the foot of the frame, darker still at the end. */}
            <div
                aria-hidden="true"
                className={cn(
                    "pointer-events-none absolute inset-0 transition-opacity duration-1000",
                    "bg-[linear-gradient(180deg,rgba(11,9,7,0.6)_0%,rgba(11,9,7,0.28)_20%,rgba(11,9,7,0.3)_50%,rgba(11,9,7,0.96)_100%)]",
                )}
            />
            <div aria-hidden="true" className={cn("pointer-events-none absolute inset-0 bg-[#0b0907]/50 transition-opacity duration-1000", last ? "opacity-100" : "opacity-0")} />
            <FilmFinish />

            {/* Top: the brand, the chapters as story bars, and a way out. */}
            <div className="absolute inset-x-0 top-0 z-10 flex items-center gap-6 px-8 pt-6">
                <Image src="/brand/fermi-wordmark.svg" alt="Fermi" width={96} height={29} unoptimized priority className="invert" />
                <div className="flex flex-1 gap-1.5" aria-hidden="true">
                    {INTRO_CHAPTERS.map((c, i) => (
                        <span key={c.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/20">
                            {i < at && <span className="block h-full w-full bg-[#F4EFE9]" />}
                            {i === at && (
                                <span
                                    key={`fill-${at}`}
                                    className={cn("block h-full w-full bg-[#F4EFE9]", c.ms > 0 && "fr-fill")}
                                    style={{ ["--fr-ms" as string]: `${c.ms}ms` }}
                                />
                            )}
                        </span>
                    ))}
                </div>
                {!last && (
                    <button
                        type="button"
                        onClick={() => go(INTRO_CHAPTERS.length - 1)}
                        data-testid="merchant-guide-intro-skip"
                        className="rounded-full px-3 py-1.5 text-sm font-semibold text-white/70 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                    >
                        <span dir={dir}>{t("guide.intro.skip")}</span>
                    </button>
                )}
            </div>

            {/* The chapter's own pictures and line. */}
            <AnimatePresence mode="wait">
                <motion.div
                    key={chapter.id}
                    className="absolute inset-0 z-[5]"
                    initial={{ opacity: 1 }}
                    exit={{ opacity: 0, filter: "blur(8px)" }}
                    transition={{ duration: 0.45 }}
                    data-testid={`merchant-guide-intro-${chapter.id}`}
                >
                    {chapter.id === "dusk" ? (
                        <DuskEnd band={band} onBand={setBand} onContinue={() => onContinue(band)} />
                    ) : (
                        <div className="flex h-full flex-col items-center justify-end gap-7 px-10 pb-32">
                            {chapter.id === "magic" && (
                                <FitBox className="min-h-0 w-full flex-1 pt-20">{revealed && <RisingApp />}</FitBox>
                            )}
                            {chapter.id === "shop" && (
                                <div className="flex w-full flex-1 items-start justify-end pr-[6vw] pt-28">
                                    <MorningNotices />
                                </div>
                            )}
                            {chapter.id === "old" && <OldDayClock minutes={oldMinutes} />}
                            {chapter.id === "night" && <NightClock />}
                            {chapter.id === "road" && <RoadTracker />}
                            <h2 id="merchant-guide-intro-title" className={cn("max-w-[18ch] text-center text-[clamp(44px,5.6vw,84px)] font-extrabold leading-[1.12] [text-shadow:0_6px_40px_rgba(0,0,0,0.55)]", DISPLAY)}>
                                <KineticTitle text={t(`guide.intro.${chapter.id}.title`)} delay={chapter.id === "magic" ? 0.15 : 0.35} />
                            </h2>
                        </div>
                    )}
                </motion.div>
            </AnimatePresence>

            {/* Bottom: back, and on to the next chapter. */}
            <div className="absolute inset-x-0 bottom-0 z-10 flex items-center justify-between px-8 pb-8">
                {at > 0 ? (
                    <button
                        type="button"
                        onClick={() => go(at - 1)}
                        data-testid="merchant-guide-intro-back"
                        className="inline-flex h-12 items-center gap-2 rounded-full px-4 text-sm font-semibold text-white/70 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                    >
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        <span dir={dir}>{t("guide.back")}</span>
                    </button>
                ) : (
                    <span />
                )}
                {!last && (
                    <button
                        type="button"
                        onClick={() => go(at + 1)}
                        data-testid="merchant-guide-intro-next"
                        aria-label={t("guide.next")}
                        className="group grid h-16 w-16 place-items-center rounded-full border border-white/25 bg-white/10 text-white shadow-[0_20px_50px_-15px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.25)] backdrop-blur-xl transition hover:scale-105 hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                    >
                        <ArrowRight className="h-6 w-6 transition-transform group-hover:translate-x-0.5" />
                    </button>
                )}
            </div>
        </div>
    );
}

/**
 * The last chapter, over the sunset. It asks first and then answers: orders a
 * day, and the hours that come back run up to their own number (Ali's vote, 24
 * Dec). Someone only starting has no hours to win back yet, so they are told
 * what is true for them, with no number.
 */
function DuskEnd({
    band,
    onBand,
    onContinue,
}: {
    band: OrdersBand | null;
    onBand: (band: OrdersBand) => void;
    onContinue: () => void;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <div className="flex h-full flex-col items-center justify-center gap-10 px-10 pt-10 text-center">
            <div className="grid min-h-[clamp(190px,24vw,330px)] place-content-center">
                <AnimatePresence mode="wait">
                    <motion.div
                        key={band === null ? "ask" : band === "starting" ? "starting" : "hours"}
                        initial={{ opacity: 0, scale: 0.9, filter: "blur(16px)" }}
                        animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
                        exit={{ opacity: 0, filter: "blur(12px)" }}
                        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                    >
                        {band === null || band === "starting" ? (
                            <h2 id="merchant-guide-intro-title" className={cn("text-[clamp(48px,6.4vw,96px)] font-extrabold leading-[1.15] [text-shadow:0_6px_40px_rgba(0,0,0,0.55)]", DISPLAY)}>
                                <KineticTitle text={t(band === null ? "guide.value.ask" : "guide.intro.dusk.starting")} delay={0.1} />
                            </h2>
                        ) : (
                            <HoursBack hours={bandSaving(band).savedHoursPerDay} />
                        )}
                    </motion.div>
                </AnimatePresence>
            </div>

            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.5, duration: 0.8 }}
                role="radiogroup"
                aria-label={t("guide.value.ask")}
                className="flex flex-wrap items-center justify-center gap-3"
            >
                {ORDERS_BANDS.map((id) => {
                    const on = band === id;
                    return (
                        <button
                            key={id}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            onClick={() => onBand(id)}
                            data-testid={`merchant-guide-orders-${id}`}
                            className={cn(
                                "rounded-full border font-bold tabular-nums backdrop-blur-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60",
                                band === null ? "h-16 px-9 text-[21px]" : "h-12 px-6 text-[17px]",
                                on
                                    ? "border-[#ffd29a] bg-[#ffd29a] text-neutral-900 shadow-[0_10px_30px_-8px_rgba(255,210,154,0.7)]"
                                    : "border-white/25 bg-white/[0.08] text-[#F4EFE9] hover:bg-white/[0.16]",
                            )}
                        >
                            <span dir={dir}>{t(`guide.value.band.${id}`)}</span>
                        </button>
                    );
                })}
            </motion.div>

            {/* Until they answer, the way in is there but quiet: the question is optional. */}
            <div className="grid h-16 place-items-center">
                {band === null ? (
                    <button
                        type="button"
                        onClick={onContinue}
                        data-testid="merchant-guide-value-continue"
                        className="rounded-full px-5 py-2.5 text-[17px] font-semibold text-white/70 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                    >
                        <span dir={dir}>{t("guide.value.continue")}</span>
                    </button>
                ) : (
                    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5, duration: 0.6 }} className="relative">
                        <span aria-hidden="true" className="fr-breathe absolute -inset-3 rounded-full bg-[#E5243B]/45 blur-2xl" />
                        <button
                            type="button"
                            onClick={onContinue}
                            data-testid="merchant-guide-value-continue"
                            className="relative inline-flex h-16 items-center gap-3 overflow-hidden rounded-full bg-[#E5243B] px-12 text-xl font-extrabold text-white shadow-[0_24px_60px_-18px_rgba(229,36,59,0.9),inset_0_1px_0_rgba(255,255,255,0.35)] transition hover:scale-[1.03] hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                        >
                            <span className="fr-sheen pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/35 to-transparent" />
                            <span dir={dir} className={cn("relative", DISPLAY)}>{t("guide.value.continue")}</span>
                            <ArrowRight className="relative h-5 w-5" />
                        </button>
                    </motion.div>
                )}
            </div>
        </div>
    );
}

/** The hours Fermi gives back at their own pace, running up from zero. */
function HoursBack({ hours }: { hours: number }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const shown = useRunUp(hours, 1.4, 0.3);
    return (
        <div className="grid justify-items-center">
            <h2 id="merchant-guide-intro-title" dir={dir} className={cn("flex items-baseline gap-5 leading-none", DISPLAY)}>
                <span className={cn("text-[clamp(120px,15vw,220px)] font-extrabold tabular-nums [filter:drop-shadow(0_10px_60px_rgba(255,190,110,0.45))]", GOLD_TEXT)} data-testid="intro-hours">
                    {shown}
                </span>
                <span dir={dir} className="text-[clamp(36px,4vw,60px)] font-extrabold text-[#F4EFE9]">
                    {t("guide.intro.dusk.hours", { count: hours })}
                </span>
            </h2>
            <span dir={dir} className={cn("-mt-2 text-[clamp(26px,2.6vw,38px)] font-bold text-[#F4EFE9]/90", DISPLAY)}>
                {t("guide.intro.dusk.back")}
            </span>
        </div>
    );
}

/**
 * One chapter's clip with a slow push in over the chapter's length. The
 * push runs on the element (not a remount), so the player and its frame
 * survive the chapter changing.
 */
function ChapterFilm({ name, ms, active }: { name: string; ms: number; active: boolean }) {
    const ref = useRef<HTMLDivElement>(null);
    const push = useRef<Animation | null>(null);
    const reduced = useReducedMotion();
    useEffect(() => {
        const el = ref.current;
        if (!el || !active || reduced || typeof el.animate !== "function") return;
        push.current?.cancel();
        push.current = el.animate([{ transform: "scale(1.03)" }, { transform: "scale(1.13)" }], {
            duration: ms || 14_000,
            easing: "cubic-bezier(0.25, 0.1, 0.25, 1)",
            fill: "forwards",
        });
    }, [active, ms, reduced]);
    return (
        <div ref={ref} className="h-full w-full scale-[1.03]">
            <FilmClip name={name} active={active} still={active ? "end" : "first"} />
        </div>
    );
}

/**
 * Shrinks what it holds to the room it is given, never grows it. On a
 * laptop screen the Orders page rising in chapter 2 was taller than the room
 * above the title and covered the top bar (Ali, 16 Dec).
 */
function FitBox({ className, children }: { className?: string; children: ReactNode }) {
    const room = useRef<HTMLDivElement>(null);
    const inner = useRef<HTMLDivElement>(null);
    const [scale, setScale] = useState(1);
    useLayoutEffect(() => {
        const outer = room.current;
        const box = inner.current;
        if (!outer || !box || typeof ResizeObserver === "undefined") return;
        const fit = (): void => {
            // offsetWidth/Height leave the scale out, so this never feeds on itself.
            const h = box.offsetHeight;
            const w = box.offsetWidth;
            if (!h || !w) return;
            const style = getComputedStyle(outer);
            const roomH = outer.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
            setScale(Math.min(1, roomH / h, outer.clientWidth / w));
        };
        fit();
        const watch = new ResizeObserver(fit);
        watch.observe(outer);
        watch.observe(box);
        return () => watch.disconnect();
    }, []);
    return (
        <div ref={room} className={cn("flex items-center justify-center", className)}>
            <div ref={inner} style={{ transform: scale < 1 ? `scale(${scale})` : undefined }}>
                {children}
            </div>
        </div>
    );
}
