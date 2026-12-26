"use client";

import { useLayoutEffect, useRef, type CSSProperties } from "react";
import { MOTION } from "./motion";

/** How near the line's own x has to come to the asked one, in pixels. */
const CLOSE = 0.25;

/**
 * The gold dot that rides a hill's line to the point being looked at, with a
 * dotted drop line under it. It travels on the line itself, over every bump
 * between two points; where nothing may move it simply stands at its point.
 */
export function HillRider({ line, x, floor, color, edge, radius }: {
    /** The line it rides, from left to right (the chart's own path). */
    line: string;
    /** Where it goes. */
    x: number;
    /** The chart's bottom, where the drop line ends. */
    floor: number;
    color: string;
    edge: string;
    radius: number;
}) {
    const track = useRef<SVGPathElement>(null);
    const dot = useRef<SVGCircleElement>(null);
    const drop = useRef<SVGLineElement>(null);
    /** Where it is now; null before it first shows. */
    const at = useRef<number | null>(null);

    useLayoutEffect(() => {
        const stand = (to: number) => {
            at.current = to;
            if (!track.current || !dot.current || !drop.current) return;
            const y = heightAt(track.current, to);
            for (const [name, value] of [["cx", to], ["cy", y]] as const) dot.current.setAttribute(name, String(value));
            for (const [name, value] of [["x1", to], ["x2", to], ["y1", y]] as const) drop.current.setAttribute(name, String(value));
        };
        const from = at.current;
        const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? true;
        if (from === null || calm || Math.abs(from - x) < 1) return stand(x);

        let next = 0;
        let began = 0;
        const ride = (now: number) => {
            began ||= now;
            const t = Math.min(1, (now - began) / (MOTION.slow * 1000));
            stand(from + (x - from) * (1 - (1 - t) ** 3));
            if (t < 1) next = requestAnimationFrame(ride);
        };
        next = requestAnimationFrame(ride);
        return () => cancelAnimationFrame(next);
    }, [line, x]);

    const still: CSSProperties = { transition: "none" };
    return (
        <g data-testid="hill-rider" className="animate-fade-in" pointerEvents="none">
            <path ref={track} d={line} fill="none" stroke="none" />
            <line ref={drop} y2={floor} stroke={color} strokeWidth={2} strokeDasharray="1 7" strokeLinecap="round" style={still} />
            <circle ref={dot} r={radius} fill={color} stroke={edge} strokeWidth={3} style={still} />
        </g>
    );
}

/** The line's height at `x`. It only ever runs to the right, so halving finds it. */
function heightAt(line: SVGPathElement, x: number): number {
    let low = 0;
    let high = line.getTotalLength();
    let spot = line.getPointAtLength(high);
    while (high - low > CLOSE) {
        const middle = (low + high) / 2;
        spot = line.getPointAtLength(middle);
        if (spot.x < x) low = middle;
        else high = middle;
    }
    return spot.y;
}
