/**
 * Geometry of the hill chart (hill-chart.tsx). Pure, no DOM: given the points
 * and the box, where each one sits, which side its words go, and which words
 * fit without touching.
 */

export interface HillPoint {
    /** What the point is: "Sat", "10:00", «أول طلب». */
    label: string;
    value: number;
    /** The value as written; the plain number when left out. */
    text?: string;
    /** Where it stands across the box, from 0 to 1. Left out, the points stand evenly apart. */
    at?: number;
}

export interface PlacedPoint {
    x: number;
    y: number;
    text: string;
    /** Words above the line (a top or a slope) or inside the hill (a dip), or the other way round where the ridge is in their way. */
    above: boolean;
    /** Has room for its words. */
    named: boolean;
    /** With `foot`: has room for its label in the row along the bottom. */
    footed: boolean;
    /** Centre of the words: the point's own x, moved in at the two edges. */
    textX: number;
}

export interface HillLayout {
    points: PlacedPoint[];
    /** A narrow box: smaller words and less margin. */
    compact: boolean;
    /** Points stand far enough apart for a dot each. */
    dotted: boolean;
    /** The even way to `goal`, from the bottom left to the right edge. */
    pace: string | null;
}

export interface HillFit {
    /**
     * How many equal places the hill has, from the left, with every point in the
     * middle of its own: so links laid over it line up, and points still to come
     * have their room.
     */
    places?: number;
    /**
     * The points are a running total on its way to this number at the right edge:
     * the hill stops at its last point, an even climb to the goal is drawn beside
     * it, and only the points asked for are marked.
     */
    goal?: number;
    /** What the top of the box stands for, when it is more than the goal: one hill held against several goals keeps its size. */
    most?: number;
    /**
     * A strip too low for words, such as a pill: the hill fills the box, and only
     * the point asked for has its dot. The first point stands `from` px in, so
     * whatever lies over the strip before it has flat ground under it. `ground`
     * is how deep the hill is at zero, for a line of words standing on it.
     */
    strip?: { from: number; ground?: number };
    /** The labels stand in one row along the bottom, as days do, and only the numbers stay at their points. */
    foot?: boolean;
}

const COMPACT_BELOW = 560;
const EDGE = 8;
/** The row of labels along the bottom: its baseline from the floor, and how near the floor a number over it may come. */
export const FOOT = 16;
const FOOT_CLEAR = 34;
/** Air between the words and the ridge: half the line and a little. */
const RIDGE_GAP = 6;
/** On the way to a goal: the hill under a point is deep enough for the point's words, and the sky over it high enough. */
const DEEP_ENOUGH = 110;
const HIGH_ENOUGH = 62;
/** Half of the biggest dot: a point at the very edge is still a whole dot. */
const DOT = 12;
/** A strip: air over the highest dot, ground under the lowest, and how far in from the end the last point stands. */
const STRIP = { top: 13, ground: 9, side: 26 };
/** The box was measured in whole pixels, rounded down: the hill runs this far past it, or a line of sky shows under it and beside it. */
const PAST = 2;

export const hillText = (p: HillPoint): string => p.text ?? p.value.toLocaleString("en-US");

export function layoutHill(points: readonly HillPoint[], width: number, height: number, first: readonly number[] = [], { places, goal, most = 0, strip, foot }: HillFit = {}): HillLayout {
    const n = points.length;
    const compact = !!strip || width < COMPACT_BELOW;
    const side = strip ? STRIP.side : compact ? 28 : 64;
    const start = strip ? strip.from : side;
    const top = strip ? STRIP.top : goal || foot ? 44 : compact ? 58 : 78;
    const base = height - (strip ? strip.ground ?? STRIP.ground : goal ? 20 : foot ? 48 : compact ? 50 : 64);
    // From zero: the hill is filled, so its height is the amount.
    const max = Math.max(goal ?? 0, most, 0, ...points.map((p) => p.value));
    const step = places ? width / places : Math.max(0, width - start - side) / Math.max(1, n - 1);
    const x = (i: number) => {
        const at = points[i].at;
        if (at !== undefined) return Math.min(Math.max(at * width, DOT), width - DOT);
        return places ? (i + 0.5) * step : n > 1 ? start + i * step : width / 2;
    };
    const y = (v: number) => (max > 0 ? base - (Math.max(0, v) / max) * (base - top) : base);

    const end = n > 0 ? x(n - 1) : 0;
    // Over the even way to the goal the words stand in the sky, under it inside the hill, each where it has the room.
    const inSky = (i: number, goal: number): boolean => {
        const top = y(points[i].value);
        return height - top < DEEP_ENOUGH || (top >= HIGH_ENOUGH && top <= base - (base - y(goal)) * (x(i) / width));
    };
    const placed = points.map((p, i): PlacedPoint => {
        const around = [points[i - 1], points[i + 1]].filter((q) => q !== undefined);
        const near = around.reduce((sum, q) => sum + q.value, 0) / (around.length || 1);
        const text = hillText(p);
        const half = halfWidth(text, foot ? "" : p.label, compact);
        const above = goal ? inSky(i, goal) : around.length === 0 || p.value >= near;
        // Inside a hill that stops at its last point, the words stay on this side of the stop.
        const room = goal && !above ? end : width;
        return { x: x(i), y: y(p.value), text, above, named: false, footed: false, textX: Math.max(Math.min(x(i), room - half - EDGE), half + EDGE) };
    });

    // The asked-for points, then the top, the latest and the biggest turns take
    // their words first; the rest only where nothing is in the way.
    const turn = (i: number) => {
        const before = points[i - 1]?.value ?? points[i].value;
        const after = points[i + 1]?.value ?? points[i].value;
        return Math.abs(2 * points[i].value - before - after);
    };
    const best = points.findIndex((p) => p.value === max);
    const byTurn = points.map((_, i) => i).sort((a, b) => turn(b) - turn(a));
    const taken: { from: number; to: number; above: boolean }[] = [];
    const inOrder = new Set(strip ? [] : goal ? first : [...first, best, n - 1, ...byTurn]);
    for (const i of inOrder) {
        const p = placed[i];
        if (!p || (foot && !p.text)) continue;
        const label = foot ? "" : points[i].label;
        const half = halfWidth(p.text, label, compact);
        const from = p.textX - half, to = p.textX + half;
        const free = (above: boolean) => !taken.some((t) => t.above === above && t.from < to && from < t.to);
        const low = foot && p.y + wordRows(false, compact).number > height - FOOT_CLEAR;
        const clear = (above: boolean) => free(above) && !(low && !above) && !ridgeCrosses(placed, i, above, label, compact);
        // An asked-for point is always named, on its own side if neither is clear of the ridge.
        // On the way to a goal the side is settled: it says ahead or behind.
        const above = (goal ? [p.above] : [p.above, !p.above]).find(clear) ?? (first.includes(i) && free(p.above) ? p.above : undefined);
        if (above === undefined) continue;
        taken.push({ from, to, above });
        p.above = above;
        p.named = true;
    }
    if (foot) {
        // The latest day first, then the rest, each where it does not touch one already there.
        const feet: { from: number; to: number }[] = [];
        for (const i of new Set([...first, n - 1, 0, ...byTurn])) {
            const p = placed[i];
            if (!p) continue;
            const half = labelWidth(points[i].label, compact) / 2 + 7;
            if (feet.some((f) => f.from < p.x + half && p.x - half < f.to)) continue;
            feet.push({ from: p.x - half, to: p.x + half });
            p.footed = true;
        }
    }

    return {
        points: placed,
        compact,
        dotted: !goal && !strip && (n < 2 || step >= 20),
        pace: goal ? `M0,${base}L${width},${y(goal)}` : null,
    };
}

const numberWidth = (text: string, compact: boolean) => text.length * (compact ? 11 : 15);
const labelWidth = (label: string, compact: boolean) => label.length * (compact ? 6.5 : 7.5);

/** Half the room a point's words need, from their length. */
function halfWidth(text: string, label: string, compact: boolean): number {
    return Math.max(numberWidth(text, compact), labelWidth(label, compact)) / 2 + 5;
}

/** Where the words' two baselines stand from the point, by side. The chart draws them there. */
export function wordRows(above: boolean, compact: boolean): { number: number; label: number } {
    if (above) return { number: -18, label: compact ? -38 : -46 };
    return compact ? { number: 30, label: 46 } : { number: 36, label: 56 };
}

const RIDGE_STEPS = 16;

/** Whether the white ridge runs through a point's number or label, were they on this side. */
function ridgeCrosses(placed: readonly PlacedPoint[], i: number, above: boolean, label: string, compact: boolean): boolean {
    const p = placed[i];
    const row = wordRows(above, compact);
    // Each row: half its width, and its height from the baseline up.
    const rows = [
        { half: numberWidth(p.text, compact) / 2, bottom: p.y + row.number, tall: compact ? 15 : 20 },
        ...(label ? [{ half: labelWidth(label, compact) / 2, bottom: p.y + row.label, tall: compact ? 10 : 12 }] : []),
    ];
    const reach = Math.max(...rows.map((r) => r.half)) + RIDGE_GAP;
    for (let j = 1; j < placed.length; j++) {
        const a = placed[j - 1], b = placed[j];
        if (b.x < p.textX - reach || a.x > p.textX + reach) continue;
        for (let k = 0; k <= RIDGE_STEPS; k++) {
            // The same curve as hillPaths(): its two handles stand halfway, level with each end.
            const t = k / RIDGE_STEPS;
            const x = a.x + (b.x - a.x) * (1.5 * t * (1 - t) + t ** 3);
            const y = a.y + (b.y - a.y) * (3 * t ** 2 - 2 * t ** 3);
            if (rows.some((r) => Math.abs(x - p.textX) < r.half + RIDGE_GAP && y < r.bottom + RIDGE_GAP && y > r.bottom - r.tall - RIDGE_GAP)) return true;
        }
    }
    return false;
}

/**
 * The ridge through the points and the hill under it, closed along the bottom.
 * It runs flat to both edges, or `stops` at its last point, on the way to a
 * goal. Flat at every point, so a top is a round top and never overshoots its
 * value.
 */
export function hillPaths(points: readonly { x: number; y: number }[], width: number, height: number, stops = false): { line: string; hill: string } {
    if (points.length === 0) return { line: "", hill: "" };
    let d = `M0,${points[0].y}L${points[0].x},${points[0].y}`;
    for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], b = points[i], mid = (a.x + b.x) / 2;
        d += `C${mid},${a.y} ${mid},${b.y} ${b.x},${b.y}`;
    }
    const end = points[points.length - 1];
    const line = `${d}L${stops ? end.x : width},${end.y}`;
    const foot = stops ? end.x : width + PAST;
    return { line, hill: `${line}L${foot},${end.y}L${foot},${height + PAST}L0,${height + PAST}Z` };
}
