import { useEffect, useState } from "react";
import { useReducedMotion } from "@/components/first-run/film";

/** How many of these moments, in ms since the scene came up, have passed; with less motion, all of them. */
export function useBeats(live: boolean, beats: readonly number[]): number {
    const still = useReducedMotion();
    const [passed, setPassed] = useState(0);
    useEffect(() => {
        if (!live || still) return;
        const timers = beats.map((ms, i) => window.setTimeout(() => setPassed(i + 1), ms));
        return () => timers.forEach((id) => window.clearTimeout(id));
    }, [live, still, beats]);
    return still ? beats.length : passed;
}
