"use client";

import { useEffect, useState } from "react";

/** More rows than this coming or going at once is another list (a tab, a filter), not a change to this one. */
const MAX_CHANGED = 5;
/** Outlives --motion-slow, the slide itself (packages/ui/src/styles/motion.css). */
const SHIFT_MS = 400;

/** The rows added to and removed from a list, or null when it is the same list or a different one altogether. */
export function rowChange(before: readonly string[], after: readonly string[]): { added: string[]; removed: number } | null {
    const had = new Set(before);
    const added = after.filter((id) => !had.has(id));
    const removed = before.length - (after.length - added.length);
    const changed = added.length + removed;
    if (changed > MAX_CHANGED) return null;
    if (changed === 0 && after.every((id, i) => id === before[i])) return null;
    // Nothing left in common: the first rows arriving, or the last leaving.
    if (added.length === after.length) return null;
    return { added, removed };
}

type RowShift = { ids: readonly string[]; shifting: boolean; added: readonly string[] };

const sameIds = (a: readonly string[], b: readonly string[]) =>
    a === b || (a.length === b.length && a.every((id, i) => id === b[i]));

/**
 * Lets a virtual list's rows slide when an order arrives, leaves or moves,
 * instead of jumping. The list renders `data-rows-shifting` on the rows'
 * container while `shifting`, and `data-row-new` on the `added` rows;
 * motion.css does the moving. It is worked out during render, not in an effect,
 * because the mark has to land together with the rows' new places: the
 * virtualizer measures rows right after the commit, and places the browser has
 * already measured no longer slide. Scrolling never marks the list, so it stays
 * free of transitions.
 */
export function useRowShift(ids: readonly string[], enabled = true): RowShift {
    const [shift, setShift] = useState<RowShift>({ ids, shifting: false, added: [] });
    let current = shift;
    if (!sameIds(shift.ids, ids)) {
        const change = enabled ? rowChange(shift.ids, ids) : null;
        current = { ids, shifting: change !== null, added: change?.added ?? [] };
        setShift(current);
    }
    useEffect(() => {
        if (!shift.shifting) return;
        const timer = window.setTimeout(
            () => setShift((now) => ({ ids: now.ids, shifting: false, added: [] })),
            SHIFT_MS,
        );
        return () => window.clearTimeout(timer);
    }, [shift]);
    return current;
}
