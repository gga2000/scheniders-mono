"use client";

import { useEffect, useRef, useState } from "react";

const RUN_MS = 700;

/**
 * An amount that runs from what it showed to its new value: once from zero
 * when it is first read, then only when it changes. Null stays null, and a
 * reader with reduced motion sees the value at once.
 */
export function useCountTo(value: number | null): number | null {
    const [shown, setShown] = useState<number | null>(null);
    const from = useRef(0);
    useEffect(() => {
        if (value === null) return;
        const still = window.matchMedia?.("(prefers-reduced-motion: no-preference)").matches !== true;
        const begin = from.current;
        if (still || begin === value) {
            from.current = value;
            return;
        }
        let frame = 0;
        const start = performance.now();
        const step = (now: number) => {
            const k = Math.min(1, Math.max(0, (now - start) / RUN_MS));
            const next = k === 1 ? value : Math.round(begin + (value - begin) * (1 - (1 - k) ** 3));
            from.current = next;
            setShown(k === 1 ? null : next);
            if (k < 1) frame = requestAnimationFrame(step);
        };
        frame = requestAnimationFrame(step);
        return () => cancelAnimationFrame(frame);
    }, [value]);
    // Nothing is running: the value itself, never a number left behind by a run that was cut short.
    return value === null ? null : (shown ?? value);
}
