import { useEffect, useEffectEvent } from "react";
import { useReducedMotion } from "@/components/first-run/film";

/**
 * Runs a scene by its own clock: `paint` gets the ms since it came up, once a
 * frame until `end`, and always gets `end` itself. With less motion the end is
 * all it gets.
 */
export function usePlay(live: boolean, end: number, paint: (ms: number) => void): void {
    const still = useReducedMotion();
    const draw = useEffectEvent(paint);
    useEffect(() => {
        if (still) {
            draw(end);
            return;
        }
        if (!live) return;
        let start: number | null = null;
        let frame = requestAnimationFrame(function step(now) {
            start ??= now;
            const ms = Math.min(now - start, end);
            draw(ms);
            if (ms < end) frame = requestAnimationFrame(step);
        });
        return () => cancelAnimationFrame(frame);
    }, [still, live, end]);
}
