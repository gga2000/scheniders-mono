"use client";

import { useEffect, useState } from "react";

/**
 * A number that runs up to its value, for the moving examples. It starts at
 * the value (what a server render and a reader with reduced motion see),
 * then replays the run every `everyMs`.
 */
export function useCountUp(to: number, everyMs = 7000, runMs = 1500): number {
    const [value, setValue] = useState(to);
    useEffect(() => {
        if (typeof window === "undefined" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
        let frame = 0;
        const run = (): void => {
            const start = performance.now();
            const step = (now: number): void => {
                const k = Math.min(1, (now - start) / runMs);
                setValue(Math.round(to * (1 - Math.pow(1 - k, 3))));
                if (k < 1) frame = requestAnimationFrame(step);
            };
            frame = requestAnimationFrame(step);
        };
        run();
        const timer = window.setInterval(run, everyMs);
        return () => {
            cancelAnimationFrame(frame);
            window.clearInterval(timer);
        };
    }, [to, everyMs, runMs]);
    return value;
}
