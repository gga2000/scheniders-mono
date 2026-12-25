"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { AnimatePresence, animate, motion } from "framer-motion";
import { FERMI_DISPLAY } from "@/app/fonts/baloo";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { hoursAndMinutes } from "@/lib/merchant-guide/value";
import { cn, formatIQD } from "@/lib/utils";
import { ExampleOrders } from "@/components/first-run/scenes/example-orders";
import { useReducedMotion } from "@/components/first-run/film";

const EASE = [0.2, 0.8, 0.2, 1] as const;
export const DISPLAY = FERMI_DISPLAY;
/**
 * Gold the light in the film is: the accent of the intro. The gradient only
 * paints inside the word's box, and the Arabic face's dots and heads stand
 * past its line, so the box reaches out (padding) without moving anything
 * (the same negative margin). Without it «فيرمي» lost the dot of its ف and
 * the dots under its ي (Ali, 16 Dec: "the text appears cut off").
 */
export const GOLD_TEXT =
    "-my-[0.35em] -mx-[0.12em] bg-gradient-to-b from-[#fff1d6] via-[#ffd29a] to-[#e8a456] bg-clip-text px-[0.12em] py-[0.35em] text-transparent";

/**
 * A line that arrives word by word out of a blur, like a film title.
 * Words between asterisks are lit in gold: "*فيرمي* يرتبها كلها".
 */
export function KineticTitle({ text, className, delay = 0.2 }: { text: string; className?: string; delay?: number }) {
    const dir = useTextDir();
    const words = text.split(" ");
    return (
        <span dir={dir} className={cn("block", className)}>
            {words.map((raw, i) => {
                const lit = raw.startsWith("*") && raw.endsWith("*");
                const word = lit ? raw.slice(1, -1) : raw;
                return (
                    <motion.span
                        key={`${i}-${word}`}
                        className={cn("inline-block", lit && GOLD_TEXT)}
                        initial={{ opacity: 0, y: 26, filter: "blur(14px)" }}
                        animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                        transition={{ delay: delay + i * 0.09, duration: 0.85, ease: EASE }}
                    >
                        {word}
                        {i < words.length - 1 ? " " : ""}
                    </motion.span>
                );
            })}
        </span>
    );
}

/** A number that runs from 0 to its value once, after `delay` seconds. */
export function useRunUp(to: number, duration = 1.6, delay = 0.3): number {
    const reduced = useReducedMotion();
    const [value, setValue] = useState(0);
    // Where the number stands now: a new target runs on from there, not from 0 again.
    const shown = useRef(0);
    useEffect(() => {
        if (reduced) return;
        const controls = animate(shown.current, to, {
            duration,
            delay: shown.current === 0 ? delay : 0,
            ease: [0.16, 1, 0.3, 1],
            onUpdate: (v) => {
                shown.current = v;
                setValue(Math.round(v));
            },
        });
        return () => controls.stop();
    }, [to, duration, delay, reduced]);
    return reduced ? to : value;
}

const glass = "border border-white/15 bg-white/[0.08] shadow-[0_20px_60px_-20px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.18)] backdrop-blur-2xl";

/** Chapter 1: the hours the old way eats, counting up in red. */
export function OldDayClock({ minutes }: { minutes: number }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const shown = hoursAndMinutes(useRunUp(minutes, 2.6, 0.6));
    return (
        // The pill reads in the reader's direction: in Arabic the hours come first, then the words (Ali, 16 Dec).
        <motion.div
            dir={dir}
            initial={{ opacity: 0, y: 18, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ delay: 0.4, duration: 0.8, ease: EASE }}
            className={cn("inline-flex items-center gap-3 rounded-full py-2.5 pl-5 pr-5 text-[#F4EFE9]", glass)}
        >
            {/* A ticking dot, not an icon (Ali, 16 Dec: no icons here). */}
            <span className="relative h-2.5 w-2.5 rounded-full bg-[#E5243B]">
                <span className="absolute inset-0 animate-ping rounded-full bg-[#E5243B]/60" />
            </span>
            <span className="text-[34px] font-extrabold leading-none tabular-nums" data-testid="intro-old-clock">
                {shown.hours}:{String(shown.minutes).padStart(2, "0")}
            </span>
            <span className="text-[15px] font-semibold text-white/75">{t("guide.intro.old.clock")}</span>
        </motion.div>
    );
}

/**
 * Chapter 2, after the light: the Orders page itself, with the real order
 * cards, rising out of the glow and settling flat.
 */
export function RisingApp() {
    const { t } = useLanguage();
    const dir = useTextDir();
    const chips = [
        { id: "all", n: 24, on: true },
        { id: "new", n: 3 },
        { id: "confirmed", n: 5 },
        { id: "courier", n: 7 },
        { id: "delivered", n: 9 },
    ];
    return (
        <div className="relative [perspective:2200px]">
            <motion.div
                aria-hidden="true"
                className="absolute -inset-x-24 -bottom-16 top-10 rounded-full bg-[radial-gradient(closest-side,rgba(255,196,120,0.55),rgba(255,140,60,0.18)_55%,transparent)] blur-3xl"
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 1.4, ease: EASE }}
            />
            <motion.div
                initial={{ opacity: 0, y: 140, rotateX: 24, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, rotateX: 0, scale: 1 }}
                transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}
                className="relative w-[1180px] max-w-[90vw] overflow-hidden rounded-[30px] border border-white/40 bg-[var(--background)] p-5 shadow-[0_90px_140px_-40px_rgba(0,0,0,0.9),0_0_0_1px_rgba(0,0,0,0.04)]"
            >
                <div className="mb-4 flex items-center gap-3">
                    <Image src="/brand/fermi-symbol.svg" alt="" width={30} height={26} unoptimized />
                    <span dir={dir} className={cn("text-xl font-extrabold text-neutral-900 dark:text-foreground", DISPLAY)}>{t("guide.intro.magic.page")}</span>
                    <span className="flex-1" />
                    {chips.map((chip) => (
                        <span
                            key={chip.id}
                            className={cn(
                                "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-bold",
                                chip.on ? "bg-neutral-900 text-white dark:bg-primary dark:text-primary-foreground" : "bg-white text-neutral-700 dark:bg-white/10 dark:text-foreground",
                            )}
                        >
                            <span dir={dir}>{t(`guide.intro.chip.${chip.id}`)}</span>
                            <span className={cn("rounded-full px-1.5 text-[11px] tabular-nums", chip.on ? "bg-white/20 dark:bg-black/10" : "bg-neutral-100 dark:bg-white/10")}>{chip.n}</span>
                        </span>
                    ))}
                </div>
                <ExampleOrders count={3} />
                <span className="fr-sheen pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/45 to-transparent" />
            </motion.div>
        </div>
    );
}

/** When, into the night chapter, the customer taps to order and the clock turns to the minute of the first notice. */
const NIGHT_ORDER_MS = 2600;

/**
 * Chapter 3: the shop's night. A quiet clock that turns over to 2:14 as
 * the customer orders: the minute of the first notice the morning shows.
 */
export function NightClock() {
    const { t } = useLanguage();
    const dir = useTextDir();
    const reduced = useReducedMotion();
    const [ordered, setOrdered] = useState(false);
    useEffect(() => {
        if (reduced) return;
        const id = window.setTimeout(() => setOrdered(true), NIGHT_ORDER_MS);
        return () => window.clearTimeout(id);
    }, [reduced]);
    // With less motion the clock shows the order's minute at once, also when that setting arrives late.
    const time = ordered || reduced ? NIGHT[0].time : "2:13";
    return (
        <motion.div
            dir={dir}
            initial={{ opacity: 0, y: 18, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ delay: 0.4, duration: 0.8, ease: EASE }}
            className={cn("inline-flex items-center gap-3 rounded-full py-2.5 pl-5 pr-5 text-[#F4EFE9]", glass)}
        >
            {/* The night's light, not an icon (Ali, 16 Dec: no icons here). */}
            <span className="h-2.5 w-2.5 rounded-full bg-[#c9d6ff] shadow-[0_0_14px_rgba(170,195,255,0.9)]" />
            <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                    key={time}
                    initial={{ opacity: 0, y: -14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 14 }}
                    transition={{ duration: 0.45, ease: EASE }}
                    className="text-[34px] font-extrabold leading-none tabular-nums"
                    data-testid="intro-night-clock"
                >
                    {t("guide.intro.shop.at", { time })}
                </motion.span>
            </AnimatePresence>
        </motion.div>
    );
}

const NIGHT: readonly { time: string; who: number; price: number }[] = [
    { time: "2:14", who: 1, price: 35000 },
    { time: "3:40", who: 2, price: 29750 },
    { time: "5:05", who: 3, price: 42000 },
];

/** Chapter 3: the night's orders waiting on the phone in the morning, like lock-screen notices.
 *  Corners in rem on purpose: globals.css greys out white boxes with 24px corners in dark mode, and a notice stays white. */
export function MorningNotices() {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <div className="grid w-[380px] gap-3">
            {NIGHT.map((notice, i) => (
                <motion.div
                    key={notice.time}
                    initial={{ opacity: 0, y: -40, scale: 0.9, filter: "blur(8px)" }}
                    animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
                    transition={{ delay: 0.7 + i * 0.75, type: "spring", stiffness: 210, damping: 22 }}
                    className="flex items-center gap-3.5 rounded-[1.5rem] border border-white/50 bg-white/75 p-3.5 pr-4 text-neutral-900 shadow-[0_24px_60px_-18px_rgba(0,0,0,0.6)] backdrop-blur-2xl"
                >
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[14px] bg-[#111214] shadow-inner">
                        <Image src="/brand/fermi-symbol.svg" alt="" width={28} height={24} unoptimized />
                    </span>
                    <span className="grid min-w-0 flex-1 justify-items-start">
                        <span dir={dir} className="text-[15px] font-extrabold">{t("ex.status.newOrder")}</span>
                        <span dir={dir} className="truncate text-[13px] font-semibold text-neutral-600">
                            {t(`ex.person.${notice.who}`)} · {formatIQD(notice.price)}
                        </span>
                    </span>
                    <span dir={dir} className="self-start text-xs font-bold tabular-nums text-neutral-500">{t("guide.intro.shop.at", { time: notice.time })}</span>
                </motion.div>
            ))}
        </div>
    );
}

const STEPS = ["new", "confirmed", "courier", "delivered"] as const;

/** Chapter 4: one order walking through its steps by itself while the courier rides. One gold line; only the end is named. */
export function RoadTracker() {
    const { t } = useLanguage();
    const dir = useTextDir();
    const reduced = useReducedMotion();
    const [lit, setLit] = useState(reduced ? STEPS.length - 1 : 0);
    useEffect(() => {
        if (reduced) return;
        const timers = STEPS.slice(1).map((_, i) => window.setTimeout(() => setLit(i + 1), 900 + i * 1100));
        return () => timers.forEach((id) => window.clearTimeout(id));
    }, [reduced]);
    const arrived = lit === STEPS.length - 1;
    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3, duration: 0.8, ease: EASE }}
            className="flex items-center gap-6"
            data-testid="intro-road-tracker"
        >
            <div className="relative flex w-[440px] items-center justify-between">
                <span className="absolute inset-x-2 top-1/2 h-[2px] -translate-y-1/2 rounded-full bg-white/20" />
                <motion.span
                    className="absolute left-2 top-1/2 h-[2px] -translate-y-1/2 origin-left rounded-full bg-[#ffd29a] shadow-[0_0_14px_rgba(255,210,154,0.9)]"
                    style={{ width: "calc(100% - 16px)" }}
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: lit / (STEPS.length - 1) }}
                    transition={{ duration: 0.9, ease: EASE }}
                />
                {STEPS.map((id, i) => {
                    const on = i <= lit;
                    return (
                        <motion.span
                            key={id}
                            animate={{ scale: i === lit ? 1.15 : 1 }}
                            transition={{ duration: 0.5, ease: EASE }}
                            className={cn(
                                "relative h-4 w-4 rounded-full border-2 transition-colors duration-500",
                                on ? "border-[#ffd29a] bg-[#ffd29a] shadow-[0_0_20px_rgba(255,210,154,0.8)]" : "border-white/40 bg-black/40 backdrop-blur-md",
                            )}
                        >
                            {i === lit && !reduced && <span className="absolute -inset-1 animate-ping rounded-full bg-[#ffd29a]/40" />}
                        </motion.span>
                    );
                })}
            </div>
            <motion.span
                initial={false}
                animate={{ opacity: arrived ? 1 : 0, x: arrived ? 0 : -12 }}
                transition={{ duration: 0.6, ease: EASE }}
                dir={dir}
                className={cn("text-[24px] font-extrabold text-[#ffd29a] [text-shadow:0_4px_24px_rgba(0,0,0,0.6)]", DISPLAY)}
            >
                {t("ex.status.delivered")}
            </motion.span>
        </motion.div>
    );
}
