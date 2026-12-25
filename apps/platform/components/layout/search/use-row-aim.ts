import { useCallback, useEffect, useRef, type RefObject } from "react";

interface Point {
    x: number;
    y: number;
}

/** How long the pointer rests on a row it met on its way to the side before that row is picked. */
export const AIM_REST_MS = 250;
/** A shorter movement says nothing about where the pointer is going. */
const MIN_TRAVEL = 4;

/** True when going on from `from` through `to` leads into `side`, a box to the right of both. */
export function headsInto(from: Point, to: Point, side: Pick<DOMRect, "left" | "top" | "bottom">): boolean {
    const dx = to.x - from.x;
    if (dx <= 0 || to.x >= side.left) return false;
    const y = to.y + ((to.y - from.y) / dx) * (side.left - to.x);
    return y >= side.top && y <= side.bottom;
}

/**
 * Lets the pointer cross the list on its way to the preview beside it. Going
 * from a row to the preview's buttons, the pointer passes over other rows; were
 * each of them picked, the preview would change under the hand and the button
 * reached would act on another order. So while the pointer heads for the side,
 * a row is picked only once the pointer rests on it.
 */
export function useRowAim(side: RefObject<HTMLElement | null>) {
    const trail = useRef<{ from: Point; heading: boolean } | null>(null);
    const resting = useRef<number | undefined>(undefined);

    /** The pointer left the row: it is not picked later. */
    const forget = useCallback(() => {
        window.clearTimeout(resting.current);
        resting.current = undefined;
    }, []);
    /** The pointer left the list: where it was going no longer says anything. */
    const leave = useCallback(() => {
        forget();
        trail.current = null;
    }, [forget]);
    useEffect(() => forget, [forget]);

    /** The pointer moved over a row: `pick` runs now, or once the pointer rests there if it is on its way to the side. */
    const over = useCallback((event: Pick<React.MouseEvent, "clientX" | "clientY">, pick: () => void) => {
        const to = { x: event.clientX, y: event.clientY };
        const box = side.current?.getBoundingClientRect();
        const before = trail.current;
        forget();
        if (!before || !box) trail.current = { from: to, heading: false };
        else if (Math.hypot(to.x - before.from.x, to.y - before.from.y) >= MIN_TRAVEL) {
            trail.current = { from: to, heading: headsInto(before.from, to, box) };
        }
        if (trail.current?.heading) resting.current = window.setTimeout(pick, AIM_REST_MS);
        else pick();
    }, [side, forget]);

    return { over, forget, leave };
}
