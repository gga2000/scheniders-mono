"use client";

import { useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { cn } from "@scheniders/shared";
import { hillPaths, hillText, layoutHill, wordRows, type HillFit, type HillPoint } from "./hill-layout";
import { HillRider } from "./hill-rider";
import { useBend } from "./use-bend";
import { useElementSize } from "./use-element-size";

export type { HillPoint } from "./hill-layout";

/**
 * The looks. `sky` is what the chart stands on: paint the card or section
 * around it with the same colour, so the words above it and the hill are one
 * picture.
 */
export const HILL_TONES = {
    red: { sky: "#d91f36", hill: "#1d1715", line: "#ffffff", ink: "#ffffff", mark: "#ffd29a" },
    night: { sky: "#1d1715", hill: "#d91f36", line: "#ffffff", ink: "#ffffff", mark: "#ffd29a" },
    dusk: { sky: "#4a1f27", hill: "#d91f36", line: "#ffffff", ink: "#ffffff", mark: "#ffd29a" },
} as const;

export type HillTone = keyof typeof HILL_TONES;

/** Fermi's display face where the page loads it (digits and Arabic), else the page's own. */
const DISPLAY = "var(--font-fermi-digits, var(--font-fermi-display, inherit)), var(--font-fermi-display, inherit)";

interface HillChartProps extends HillFit {
    points: readonly HillPoint[];
    /** What the chart shows, for screen readers: "Orders in the last 7 days". */
    label: string;
    tone?: HillTone;
    /** The point to stand out: gold, and always named. */
    highlight?: number;
    /** The line draws itself once. For a moment, never for a page opened daily. */
    draw?: boolean;
    /** Its size: fills its parent (at least 160 px tall) unless said here. */
    className?: string;
    /**
     * Told which point is being looked at, null when none is, for a page that
     * says its number itself. A gold dot then rides the line to that point, and
     * the words on the hill stay as they are.
     */
    onPoint?: (point: number | null) => void;
    /** Laid over the hill: links for its points. */
    children?: ReactNode;
}

/**
 * One measure over time as a hill: a white ridge with a dot at every point, its
 * number in the display face, and a solid hill under it. Words go only where
 * they fit; pointing anywhere names the nearest point. Other points (30 days
 * for 7, orders for money) bend the same hill into its new shape, and its words
 * come back once it rests. Newer numbers for the same days bend it too: words
 * that keep their side of the ridge ride on their points.
 */
export function HillChart({ points, label, tone = "red", highlight, draw = false, places, goal, most, strip, className = "h-full min-h-40", onPoint, children }: HillChartProps) {
    const [ref, { width, height }] = useElementSize<HTMLDivElement>();
    const [pointed, setPointed] = useState<number | null>(null);
    const look = HILL_TONES[tone];
    const first = [onPoint ? null : pointed, highlight].filter((i): i is number => typeof i === "number");
    const hill = width > 0 && height > 0 ? layoutHill(points, width, height, first, { places, goal, most, strip }) : null;
    const { spots, bending, before } = useBend(hill?.points ?? [], `${width}x${height}`, label);
    const paths = hillPaths(spots, width, height, Boolean(goal));
    // While the hill bends it may hold more points than it ends with: the last ones are these.
    const spot = (i: number) => spots[i + spots.length - points.length];

    const lookAt = (i: number | null) => {
        if (i === pointed) return;
        setPointed(i);
        onPoint?.(i);
    };
    const point = (e: PointerEvent<HTMLDivElement>) => {
        if (!hill || hill.points.length === 0) return;
        const at = e.clientX - e.currentTarget.getBoundingClientRect().left;
        const near = hill.points.reduce((best, p, i) => (Math.abs(p.x - at) < Math.abs(hill.points[best].x - at) ? i : best), 0);
        lookAt(near);
    };

    // The dotted climb and the rider's drop line run behind the words, never through them.
    const clear = (above: boolean, dropped: boolean): CSSProperties => (goal || (dropped && !above) ? { paintOrder: "stroke", stroke: above ? look.sky : look.hill, strokeWidth: 8, strokeLinejoin: "round" } : {});
    const number: CSSProperties = { fontFamily: DISPLAY, fontWeight: 700, fontSize: hill?.compact ? 20 : 27, fontVariantNumeric: "tabular-nums" };
    const words: CSSProperties = { fontWeight: 600, fontSize: hill?.compact ? 12 : 14 };

    return (
        <div ref={ref} dir="ltr" className={cn("relative", className)} onPointerMove={point} onPointerLeave={() => lookAt(null)}>
            {hill && (
                <svg
                    width={width}
                    height={height}
                    style={{ position: "absolute", inset: 0, display: "block", overflow: "visible" }}
                    role="img"
                    aria-label={`${label}: ${points.map((p) => `${p.label} ${hillText(p)}`).join(", ")}`}
                >
                    <path d={paths.hill} fill={look.hill} />
                    {hill.pace && (
                        <path
                            data-testid="hill-pace" d={hill.pace} fill="none" stroke={look.mark} strokeWidth={hill.compact ? 2.5 : 3} strokeDasharray="9 9"
                            // Turns to another goal instead of jumping to it (where `d` can be animated).
                            style={{ transition: "d var(--motion-slow) var(--motion-ease-out)" }}
                        />
                    )}
                    <path d={paths.line} fill="none" stroke={look.line} strokeWidth={hill.compact ? 3 : 4} pathLength={draw ? 1 : undefined} className={draw ? "motion-draw" : undefined} />
                    {/* Under the points, so its drop line runs behind their words. */}
                    {onPoint && pointed !== null && hill.points[pointed] && !bending && (
                        <HillRider line={paths.line} x={hill.points[pointed].x} floor={height} color={look.mark} edge={HILL_TONES.red.hill} radius={hill.compact ? 7 : 10} />
                    )}
                    {hill.points.map((p, i) => {
                        const marked = i === highlight;
                        const active = !onPoint && i === pointed;
                        if (!hill.dotted && !p.named && !(strip && marked)) return null;
                        const was = before?.[i];
                        const rides = was?.named && was.above === p.above;
                        const stands = rides ? spot(i).y : p.y;
                        const row = wordRows(p.above, hill.compact);
                        return (
                            <g key={i}>
                                {!(onPoint && i === pointed && !bending) && <circle cx={spot(i).x} cy={spot(i).y} r={(hill.compact ? 5 : 7) + (active || marked ? 2 : 0)} fill={marked ? look.mark : look.line} stroke={HILL_TONES.red.hill} strokeWidth={3} />}
                                {p.named && (
                                    <g style={bending && !rides ? { opacity: 0, transition: "none" } : { transition: "opacity var(--motion-base)" }}>
                                        <text x={p.textX} y={stands + row.number} textAnchor="middle" fill={marked ? look.mark : look.ink} style={{ ...number, ...clear(p.above, Boolean(onPoint) && i === pointed) }}>{p.text}</text>
                                        <text x={p.textX} y={stands + row.label} textAnchor="middle" fill={look.ink} style={{ ...words, ...clear(p.above, Boolean(onPoint) && i === pointed), unicodeBidi: "plaintext" }}>{points[i].label}</text>
                                    </g>
                                )}
                            </g>
                        );
                    })}
                </svg>
            )}
            {children}
        </div>
    );
}
