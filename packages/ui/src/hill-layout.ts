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
    /** Words above the line (a top or a slope) or inside the hill (a dip). */
    above: boolean;
    /** Has room for its words. */
    named: boolean;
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
}

const COMPACT_BELOW = 560;
const EDGE = 8;
/** On the way to a goal: the hill under a point is deep enough for the point's words, and the sky over it high enough. */
const DEEP_ENOUGH = 110;
const HIGH_ENOUGH = 62;
/** Half of the biggest dot: a point at the very edge is still a whole dot. */
const DOT = 12;
/** The box was measured in whole pixels, rounded down: the hill runs this far past it, or a line of sky shows under it and beside it. */
const PAST = 2;

export const hillText = (p: HillPoint): string => p.text ?? p.value.toLocaleString("en-US");

export function layoutHill(points: readonly HillPoint[], width: number, height: number, first: readonly number[] = [], { places, goal, most = 0 }: HillFit = {}): HillLayout {
    const n = points.length;
    const compact = width < COMPACT_BELOW;
    const side = compact ? 28 : 64;
    const top = goal ? 44 : compact ? 58 : 78;
    const base = height - (goal ? 20 : compact ? 50 : 64);
    // From zero: the hill is filled, so its height is the amount.
    const max = Math.max(goal ?? 0, most, 0, ...points.map((p) => p.value));
    const step = places ? width / places : (width - 2 * side) / Math.max(1, n - 1);
    const x = (i: number) => {
        const at = points[i].at;
        if (at !== undefined) return Math.min(Math.max(at * width, DOT), width - DOT);
        return places ? (i + 0.5) * step : n > 1 ? side + i * step : width / 2;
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
        const half = halfWidth(text, p.label, compact);
        const above = goal ? inSky(i, goal) : around.length === 0 || p.value >= near;
        // Inside a hill that stops at its last point, the words stay on this side of the stop.
        const room = goal && !above ? end : width;
        return { x: x(i), y: y(p.value), text, above, named: false, textX: Math.max(Math.min(x(i), room - half - EDGE), half + EDGE) };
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
    for (const i of new Set(goal ? first : [...first, best, n - 1, ...byTurn])) {
        const p = placed[i];
        if (!p) continue;
        const half = halfWidth(p.text, points[i].label, compact);
        const box = { from: p.textX - half, to: p.textX + half, above: p.above };
        if (taken.some((t) => t.above === box.above && t.from < box.to && box.from < t.to)) continue;
        taken.push(box);
        p.named = true;
    }

    return {
        points: placed,
        compact,
        dotted: !goal && (n < 2 || step >= 20),
        pace: goal ? `M0,${base}L${width},${y(goal)}` : null,
    };
}

/** Half the room a point's words need, from their length. */
function halfWidth(text: string, label: string, compact: boolean): number {
    return Math.max(text.length * (compact ? 11 : 15), label.length * (compact ? 6.5 : 7.5)) / 2 + 5;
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
