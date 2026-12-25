"use client";

import { motion } from "framer-motion";
import { SPRING_MOVE } from "@scheniders/ui/motion";
import type { BimoMood } from "@/lib/helper/mood";

const RED = "#d91f36";
const INK = "#1d1715";
const GOLD = "#ffd29a";
const EYES = [98, 158];

/** How far the head tips, where the eyes look, and where the letter's dot is: his ball. */
const MOODS: Record<BimoMood, { tilt: number; look: [number, number]; ball: [number, number] }> = {
    hi: { tilt: 0, look: [0, 0], ball: [128, 214] },
    listen: { tilt: -9, look: [8, 3], ball: [128, 214] },
    think: { tilt: 6, look: [5, -9], ball: [206, 40] },
    done: { tilt: 0, look: [0, 0], ball: [128, 34] },
    sorry: { tilt: 0, look: [-6, 8], ball: [128, 216] },
};

/**
 * Bimo: the letter ب as a smile, with its dot for a ball. He wears his own red
 * tile, so he reads the same on light and dark. `small` is the heavier cut for
 * 32 px and under. He blinks only where `lively`, and his ball hops only while
 * he thinks.
 */
export function BimoLogo({ className, mood = "hi", small = false, lively = false }: { className: string; mood?: BimoMood; small?: boolean; lively?: boolean }) {
    const { tilt, look, ball } = MOODS[mood];
    return (
        <svg viewBox="0 0 256 256" aria-hidden className={`shrink-0 ${className}`}>
            <rect width="256" height="256" rx="72" fill={RED} />
            <motion.g initial={false} animate={{ rotate: tilt }} transition={SPRING_MOVE} style={{ transformBox: "view-box", transformOrigin: "50% 50%" }}>
                {mood === "done" ? (
                    EYES.map((x) => (
                        <path key={x} d={`M${x - 21} 104Q${x} 66 ${x + 21} 104`} fill="none" stroke="#fff" strokeWidth="13" strokeLinecap="round" />
                    ))
                ) : (
                    <g className={lively ? "bimo-blink" : undefined}>
                        {EYES.map((x) => (
                            <g key={x}>
                                <ellipse cx={x} cy="100" rx={small ? 28 : 25} ry={small ? 31 : 29} fill="#fff" />
                                <motion.circle cx={x} cy="100" r={small ? 14.5 : 13} fill={INK} initial={false} animate={{ x: look[0], y: look[1] }} transition={SPRING_MOVE} />
                            </g>
                        ))}
                    </g>
                )}
                {mood === "sorry" && <path d="M66 96L128 62V50H66ZM190 96L128 62V50H190Z" fill={RED} />}
                <path d="M39 97C39 191 217 191 217 97" fill="none" stroke={INK} strokeWidth={small ? 42 : 38} strokeLinecap="round" />
            </motion.g>
            <motion.g initial={false} animate={{ x: ball[0], y: ball[1] }} transition={SPRING_MOVE}>
                <circle r={small ? 21 : 19} fill={GOLD} className={mood === "think" ? "bimo-hop" : undefined} />
            </motion.g>
        </svg>
    );
}
