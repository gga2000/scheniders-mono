"use client";

import type { CSSProperties } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Check } from "lucide-react";
import { EASE_MOVE } from "@scheniders/ui/motion";
import { balooArabic, FERMI_DISPLAY } from "@/app/fonts/baloo";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { ORDER_WALK, orderWalkNameKey } from "@/lib/merchant-guide/first-order";
import { cn } from "@/lib/utils";
import { Clouds, Door, ParcelScene } from "./parcel-scenes";
import { BEYOND, FAR_HILLS, H, INK, NEAR_HILLS, RIDGE, STAGE_COLOR, STOPS, W, WHITE } from "./parcel-stage";

/** Left of a W-wide picture, in the middle of a wide screen; on a narrow one it follows the parcel. */
const follow = (x: number): string => {
    const spare = "(100vw - var(--w))";
    return `translateX(clamp(min(${spare} / 2, ${spare}), 50vw - var(--w) * ${(x / W).toFixed(3)}, max(${spare} / 2, 0px)))`;
};

/**
 * What a status means, shown instead of listed (Ali's vote, 24 Dec): one
 * parcel climbs the hill from «جديد» to «مكتمل», one stop at a time. Every
 * stage floods the sky with its own colour from where the parcel stands, and
 * plays its own small scene. It fills the screen it is on: the parent gives
 * `--bar` and `--sky`, the room kept free under and over the picture, and
 * `--edge`, the margin its words keep.
 */
export function ParcelClimb({ stop, onStop }: { stop: number; /** A stage already reached was pressed: show it again. */ onStop: (stop: number) => void }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const still = useReducedMotion();
    const now = ORDER_WALK[stop];
    const before = ORDER_WALK[Math.max(0, stop - 1)];
    const { x, y } = STOPS[stop];
    // The day goes by with the order: the sun rises on «جديد» and is high by «مكتمل».
    const sun = { x: 52 + stop * 47, y: 104 - Math.sin((stop / (ORDER_WALK.length - 1)) * Math.PI * 0.62) * 62 };

    return (
        <div data-testid="parcel-climb" data-stop={now} className={cn(balooArabic.variable, "absolute inset-0 text-white")} style={{ "--w": `calc((100dvh - var(--bar) - var(--sky)) * ${W / H})` } as CSSProperties}>
            <div
                className="absolute bottom-(--bar) left-0 w-(--w) [container-type:inline-size]"
                style={{ aspectRatio: `${W} / ${H}`, transform: follow(x), transition: still ? "none" : `transform 0.9s cubic-bezier(${EASE_MOVE.join()})` }}
            >
                <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
                    <clipPath id="parcel-sky">
                        <path d={`${RIDGE} V${-BEYOND} H${-BEYOND}Z`} />
                    </clipPath>
                    <g clipPath="url(#parcel-sky)">
                        <rect x={-BEYOND} y={-BEYOND} width={W + BEYOND * 2} height={H + BEYOND} fill={STAGE_COLOR[before]} />
                        <motion.circle
                            key={now}
                            cx={x}
                            cy={y}
                            r={W + BEYOND}
                            fill={STAGE_COLOR[now]}
                            initial={{ scale: 0 }}
                            animate={{ scale: 1 }}
                            transition={{ duration: 1.1, delay: stop === 0 ? 0 : 0.1, ease: EASE_MOVE }}
                        />
                        <motion.g initial={false} animate={sun} transition={{ duration: 1.2, ease: EASE_MOVE }} fill={WHITE}>
                            <circle r={46} fillOpacity={0.07} />
                            <circle r={30} fillOpacity={0.13} />
                        </motion.g>
                        <motion.g initial={false} animate={{ x: stop * -4 }} transition={{ duration: 1.1, ease: EASE_MOVE }} fill={INK} fillOpacity={0.09}>
                            <path d={`${FAR_HILLS} V${H} H${-BEYOND}Z`} />
                        </motion.g>
                        <motion.g initial={false} animate={{ x: stop * -9 }} transition={{ duration: 1.1, ease: EASE_MOVE }} fill={INK} fillOpacity={0.16}>
                            <path d={`${NEAR_HILLS} V${H} H${-BEYOND}Z`} />
                            {PALMS.map((palm) => (
                                <Palm key={palm.x} {...palm} />
                            ))}
                        </motion.g>
                    </g>
                    <path d={RIDGE} fill="none" stroke={WHITE} strokeWidth="3.2" strokeOpacity="0.3" />
                    <motion.g
                        initial={false}
                        animate={{ clipPath: `inset(-20px ${(100 * (W + BEYOND - x)) / (W + BEYOND * 2)}% -20px 0%)` }}
                        transition={{ duration: 0.6, ease: EASE_MOVE }}
                    >
                        <path d={RIDGE} fill="none" stroke={WHITE} strokeWidth="3.2" />
                    </motion.g>
                    {now === "in_transit" && <Clouds />}
                    {now !== "delivered" && now !== "completed" && <Door />}
                    <g key={now}>
                        <ParcelScene stage={now} />
                    </g>
                </svg>

                <ol>
                    {ORDER_WALK.map((name, i) => (
                        <li
                            key={name}
                            aria-current={i === stop ? "step" : undefined}
                            className="absolute w-[16%] -translate-x-1/2"
                            style={{ left: `${(STOPS[i].x / W) * 100}%`, top: `${(STOPS[i].y / H) * 100}%` }}
                        >
                            <button
                                type="button"
                                disabled={i >= stop}
                                onClick={() => onStop(i)}
                                className="absolute inset-x-0 -top-[2.4cqw] grid justify-items-center rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                            >
                                <span className="grid h-[4.8cqw] place-items-center">
                                    <span
                                        key={i <= stop ? "reached" : "ahead"}
                                        className={cn("grid place-items-center rounded-full border-[0.5cqw]", i <= stop ? "h-[4.8cqw] w-[4.8cqw] animate-pop-in border-white" : "h-[3.4cqw] w-[3.4cqw] border-white/50")}
                                        style={{ background: i <= stop ? STAGE_COLOR[name] : INK }}
                                    >
                                        {i < stop && <Check className="h-[2.8cqw] w-[2.8cqw] animate-pop-in" strokeWidth={4} aria-hidden="true" />}
                                    </span>
                                </span>
                                <span
                                    dir={dir}
                                    className={cn("mt-[0.4cqw] text-center text-[clamp(12px,2.35cqw,30px)] leading-tight", i === stop ? "font-bold text-white" : i < stop ? "text-white/80" : "text-white/55")}
                                >
                                    {t(orderWalkNameKey(name))}
                                </span>
                            </button>
                        </li>
                    ))}
                </ol>
            </div>

            <motion.h2
                key={now}
                id="parcel-stage-title"
                dir={dir}
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.3 }}
                className={cn(FERMI_DISPLAY, "absolute left-(--edge) top-[72px] md:top-[84px] max-w-[88vw] text-left text-[clamp(34px,calc(var(--w)*0.07),104px)] font-extrabold leading-[1.1]")}
                style={{ color: now === "completed" ? INK : WHITE }}
            >
                {t(`guide.fo.walk.${now}`)}
            </motion.h2>
        </div>
    );
}

const PALMS = [
    { x: -196, y: 134, size: 0.8 },
    { x: -92, y: 146, size: 1.1 },
    { x: -70, y: 146, size: 0.75 },
    { x: 118, y: 134, size: 1 },
    { x: 137, y: 137, size: 0.72 },
    { x: 392, y: 126, size: 0.95 },
    { x: 478, y: 142, size: 1.1 },
    { x: 500, y: 140, size: 0.75 },
] as const;

/** A date palm on the hills behind. */
function Palm({ x, y, size }: { x: number; y: number; size: number }) {
    return (
        <g transform={`translate(${x} ${y}) scale(${size})`} fill="none" stroke={INK} strokeOpacity={0.16} strokeLinecap="round">
            <path d="M0,4 Q3,-14 0,-32" strokeWidth={4} />
            <path d="M0,-32 Q-10,-42 -19,-31 M0,-32 Q-13,-35 -17,-22 M0,-32 Q-5,-46 -13,-46 M0,-32 Q10,-42 19,-31 M0,-32 Q13,-35 17,-22 M0,-32 Q5,-46 13,-46" strokeWidth={3} />
        </g>
    );
}
