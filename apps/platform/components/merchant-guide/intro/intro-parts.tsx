"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { AnimatePresence, animate, motion } from "framer-motion";
import { FERMI_DISPLAY } from "@/app/fonts/baloo";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn, formatIQD } from "@/lib/utils";
import { useReducedMotion } from "@/components/first-run/film";

export { GOLD_TEXT, KineticTitle } from "@/components/first-run/kinetic-title";

const EASE = [0.2, 0.8, 0.2, 1] as const;
export const DISPLAY = FERMI_DISPLAY;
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

/** When, into the night chapter, the customer taps to order and the clock turns to the minute of the first notice. */
const NIGHT_ORDER_MS = 2600;

/**
 * Chapter 1: the shop's night. A quiet clock that turns over to 2:14 as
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

/** Chapter 2: the night's orders waiting on the phone in the morning, like lock-screen notices.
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

/** Chapter 3: one order walking through its steps by itself while the courier rides. One gold line; only the end is named. */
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
