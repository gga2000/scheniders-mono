import { useEffect, useState } from "react";

/** How many of these moments, in ms since the scene came up, have passed. */
export function useBeats(live: boolean, beats: readonly number[]): number {
    const [passed, setPassed] = useState(0);
    useEffect(() => {
        if (!live) return;
        const timers = beats.map((ms, i) => window.setTimeout(() => setPassed(i + 1), ms));
        return () => timers.forEach((id) => window.clearTimeout(id));
    }, [live, beats]);
    return passed;
}
