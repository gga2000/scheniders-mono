"use client";

import { useLayoutEffect, useRef, useState } from "react";

/** Where a point of a line stands in its box, in pixels. */
export interface Spot {
    x: number;
    y: number;
}

const MS = 760;
/** How far behind today's point the oldest one starts, as a share of the time. */
const WAVE = 0.24;
/** How much faster the days that fold away lie down than they move. */
const FLAT = 2;

/**
 * The spots to draw now: when a chart's line gets other points, it bends from
 * the old shape into the new one instead of being swapped for it.
 *
 * Both lines end at the same day, today. So the last points are the same days,
 * which slide to their new places, while the days that were out of view unfold
 * from the left edge (or fold back into it). A new box size is not a new shape:
 * there the line just stands in its new place.
 *
 * `asks` is what the chart answers ("Orders in the last 7 days"). When it bends
 * for newer numbers to the same question (an order came in), `before` holds the
 * same points as they were; for another question it is null.
 */
export function useBend<T extends Spot>(target: readonly T[], box: string, asks: string): { spots: readonly Spot[]; bending: boolean; before: readonly T[] | null } {
    const [frame, setFrame] = useState<{ box: string; spots: Spot[]; before: readonly T[] | null } | null>(null);
    // What is drawn now; `points` is null while it is on its way to the answer of another question.
    const stands = useRef<{ box: string; asks: string; spots: readonly Spot[]; points: readonly T[] | null } | null>(null);
    const latest = useRef(target);
    useLayoutEffect(() => {
        latest.current = target;
    });

    const shape = shapeOf(target);
    useLayoutEffect(() => {
        const to = latest.current;
        const from = stands.current;
        const rest = () => {
            stands.current = { box, asks, spots: to, points: to };
            setFrame(null);
        };
        const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? true;
        if (!from || from.box !== box || from.spots.length === 0 || to.length === 0 || shapeOf(from.spots) === shape || calm) return rest();

        const before = from.asks === asks && from.points?.length === to.length ? from.points : null;
        const show = (t: number) => {
            const spots = bentLine(from.spots, to, t);
            // A change that comes while this one still moves carries on from here.
            stands.current = { box, asks, spots, points: before && to };
            setFrame({ box, spots, before });
        };
        let next = 0;
        let began = 0;
        const draw = (now: number) => {
            began ||= now;
            const t = (now - began) / MS;
            if (t >= 1) return rest();
            show(t);
            next = requestAnimationFrame(draw);
        };
        show(0);
        next = requestAnimationFrame(draw);
        return () => cancelAnimationFrame(next);
    }, [shape, box, asks]);

    if (frame === null || frame.box !== box) return { spots: target, bending: false, before: null };
    return { spots: frame.spots, bending: true, before: frame.before };
}

const shapeOf = (line: readonly Spot[]) => line.map((p) => `${p.x},${p.y}`).join(" ");

/** The line at `t` (0 to 1) of the way, lined up by its last point; as many spots as the longer of the two. */
export function bentLine(from: readonly Spot[], to: readonly Spot[], t: number): Spot[] {
    const n = Math.max(from.length, to.length);
    const at = (line: readonly Spot[], i: number) => line[Math.max(0, i - (n - line.length))];
    // Sideways all points keep one pace, so none passes its neighbour; up and
    // down the bend runs from today back to the oldest day.
    const across = settle(t);
    const wave = (i: number) => settle((t - (n > 1 ? (WAVE * (n - 1 - i)) / (n - 1) : 0)) / (1 - WAVE));
    const height = (i: number) => at(from, i).y + (at(to, i).y - at(from, i).y) * wave(i);
    // The days before this one stand in the longer line only. They keep to its
    // edge and lie flat before they get close, or they would crumple there.
    const edge = n - Math.min(from.length, to.length);
    const folds = from.length > to.length;
    const longer = folds ? from : to;
    return Array.from({ length: n }, (_, i) => ({
        x: at(from, i).x + (at(to, i).x - at(from, i).x) * across,
        y: i >= edge ? height(i) : height(edge) + (longer[i].y - longer[edge].y) * (folds ? 1 - settle(t * FLAT) : wave(i)),
    }));
}

/** A spring with no overshoot: starts softly, moves fast, settles slowly. */
function settle(t: number): number {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    const speed = 8.5;
    const end = 1 - (1 + speed) * Math.exp(-speed);
    return (1 - (1 + speed * t) * Math.exp(-speed * t)) / end;
}
