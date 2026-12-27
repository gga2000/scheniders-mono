"use client";

import { useEffect, useRef } from "react";
import { MOTION, springEasing } from "@scheniders/ui/motion";
import { cn } from "@/lib/utils";

/** Milliseconds from the panel closing until he is out of it and its edge has passed the button (`leave` in lib/helper/bimo/acts.ts). */
const COMES_HOME = 280;
/** Milliseconds until he has poured out onto the page (`comesOut` in lib/helper/bimo/page/ways.ts), and between his two footprints. */
const [HAS_LEFT, STEP] = [900, 160];
/** Milliseconds between two blinks, at the least and at the most. */
const [SOONEST, LATEST] = [6_000, 14_000];
/** The corner of each footprint, and which way it goes for one step. */
const PRINTS = [
    { x: 29, y: 45, steps: "group-hover:-translate-y-[23px]" },
    { x: 54, y: 22, steps: "group-hover:translate-y-[23px]" },
] as const;
/** The app's own transition for everything knows nothing of moves (app/globals.css). */
const MOVES = "transition-[translate,scale]! ease-[var(--motion-ease-pop)]!";

const isStill = () => document.hidden || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Bimo drawn once, for the top bar: a drop with two eyes. They are short, high
 * and a little turned, because at this size two tall ones in the middle read as
 * a pause sign. Neon on black in the light app, black on neon in the dark one,
 * so he stands out on both. Inside a `group`, he opens his eyes wide when the
 * pointer comes. He blinks now and then. While he is in his `panel` the drop is
 * empty; while he is out on the `page` two footprints say so. He lands in it
 * when he comes back.
 */
export function BimoMark({ at = "home", className }: { at?: "home" | "panel" | "page"; className?: string }) {
    const isOut = at === "page";
    const dropRef = useRef<SVGSVGElement>(null);
    const eyesRef = useRef<SVGGElement>(null);
    const printsRef = useRef<SVGGElement>(null);
    const was = useRef(at);

    useEffect(() => {
        const from = was.current;
        was.current = at;
        if (at !== "home") return;
        if (from !== "home" && !isStill()) {
            const landing = { delay: from === "panel" ? COMES_HOME : 0, duration: MOTION.slow * 1000, easing: springEasing() };
            dropRef.current?.animate([{ scale: "1.18 0.78", translate: "0 4px" }, { scale: "1", translate: "0 0" }], landing);
            // Backwards: they are shut until he lands.
            eyesRef.current?.animate([{ scale: "1 0" }, { scale: "1" }], { ...landing, fill: "backwards" });
        }
        // A timer starts each blink: an animation without an end keeps the whole page drawing.
        let timer = 0;
        const rest = () => {
            timer = window.setTimeout(() => {
                if (!isStill()) eyesRef.current?.animate([{ offset: 0.45, scale: "1 0.08" }], MOTION.base * 1000);
                rest();
            }, SOONEST + Math.random() * (LATEST - SOONEST));
        };
        rest();
        return () => window.clearTimeout(timer);
    }, [at]);

    // One foot, and the other.
    useEffect(() => {
        if (!isOut || isStill()) return;
        [...(printsRef.current?.children ?? [])].forEach((print, i) =>
            print.animate([{ opacity: 0, scale: "0.3" }, { opacity: 1, scale: "1" }], { delay: HAS_LEFT + i * STEP, duration: MOTION.slow * 1000, easing: springEasing(), fill: "backwards" }),
        );
    }, [isOut]);

    return (
        <svg ref={dropRef} viewBox="8.5 9 84 84" aria-hidden="true" className={cn("shrink-0", className)}>
            <path
                className="fill-[#111111] dark:fill-[#EFFF00]"
                d="M88.6 62.5C86.6 69.3 83.6 77.3 78.6 81.7C73.5 86.2 65.3 88 58.4 89.3C51.4 90.6 43.4 91.8 37.1 89.7C30.8 87.6 24.9 81.9 20.3 76.7C15.8 71.5 10.6 64.9 9.7 58.6C8.7 52.2 12 44.6 14.5 38.5C17 32.3 19.9 25.9 24.6 21.7C29.2 17.6 35.9 15.6 42.3 13.8C48.7 11.9 56.6 8.9 62.8 10.5C69.1 12 75.3 17.9 79.9 23.1C84.5 28.2 89.1 34.8 90.5 41.4C92 48 90.6 55.8 88.6 62.5Z"
            />
            <g
                ref={eyesRef}
                className={cn(
                    "origin-center fill-[#EFFF00] [transform-box:fill-box] dark:fill-[#111111]",
                    MOVES,
                    at !== "home" ? "scale-y-0" : "group-hover:translate-y-[7px] group-hover:scale-y-[1.35]",
                )}
            >
                <rect x="32.75" y="24" width="16.5" height="32" rx="8.25" transform="rotate(5 41 40)" />
                <rect x="56.75" y="21" width="16.5" height="32" rx="8.25" transform="rotate(5 65 37)" />
            </g>
            {isOut && (
                <g ref={printsRef} className="fill-[#EFFF00] dark:fill-[#111111]">
                    {PRINTS.map(({ x, y, steps }) => (
                        <g key={x} className={cn("origin-center [transform-box:fill-box]", MOVES, steps)}>
                            <g transform={`rotate(12 ${x + 8} ${y + 16})`}>
                                <rect x={x} y={y} width="16" height="21" rx="8" />
                                <rect x={x + 2} y={y + 24} width="12" height="9" rx="4.5" />
                            </g>
                        </g>
                    ))}
                </g>
            )}
        </svg>
    );
}
