import { useEffect, useState } from "react";

/** Whole seconds until `at` (a Date.now() time), counted down once a second; 0 once it has passed. */
export function useSecondsUntil(at: number): number {
    const [left, setLeft] = useState(0);
    useEffect(() => {
        const tick = () => setLeft(Math.max(0, Math.ceil((at - Date.now()) / 1000)));
        tick();
        if (at <= Date.now()) return;
        const timer = setInterval(tick, 1000);
        return () => clearInterval(timer);
    }, [at]);
    return left;
}
