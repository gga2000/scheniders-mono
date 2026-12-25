import { z } from "zod";
import type { FirstOrder, ShopDay } from "./shop-day";

/** Something worth stopping for. One is shown at a time, the rarest first. */
export type Win =
    | { kind: "first"; order: FirstOrder }
    | { kind: "goal"; day: ShopDay; goal: number; at: string };

/** What this device has already celebrated, by shop. */
const seenSchema = z.object({
    first: z.boolean().optional(),
    /** The day and the goal that were celebrated: «2026-12-24:20». */
    goal: z.string().optional(),
});
export type SeenWins = z.infer<typeof seenSchema>;

const goalMark = (day: string, goal: number): string => `${day}:${goal}`;

export function nextWin(day: ShopDay, seen: SeenWins): Win | null {
    if (day.first_order && !seen.first) return { kind: "first", order: day.first_order };
    if (day.goal !== null && day.reached_at && seen.goal !== goalMark(day.day, day.goal)) {
        return { kind: "goal", day, goal: day.goal, at: day.reached_at };
    }
    return null;
}

const KEY = "fermiWins";
/** Kept beside the storage: where it is blocked, a win still shows only once in a visit. */
const visit = new Map<string, SeenWins>();

export function readSeenWins(tenantId: string): SeenWins {
    const kept = visit.get(tenantId);
    if (kept) return kept;
    let seen: SeenWins = {};
    try {
        const stored = seenSchema.safeParse(JSON.parse(window.localStorage.getItem(`${KEY}:${tenantId}`) ?? "{}"));
        if (stored.success) seen = stored.data;
    } catch {
        // Storage blocked, or not JSON: nothing was celebrated as far as this device knows.
    }
    visit.set(tenantId, seen);
    return seen;
}

function remember(tenantId: string, more: SeenWins): void {
    const seen = { ...readSeenWins(tenantId), ...more };
    visit.set(tenantId, seen);
    try {
        window.localStorage.setItem(`${KEY}:${tenantId}`, JSON.stringify(seen));
    } catch {
        // Same: this visit remembers it.
    }
}

export function rememberWin(tenantId: string, win: Win): void {
    remember(tenantId, win.kind === "first" ? { first: true } : { goal: goalMark(win.day.day, win.goal) });
}

/** A goal set at or under what has already come in is not a win: it was never worked for. */
export function skipGoalAlreadyMet(tenantId: string, day: ShopDay, goal: number): void {
    if (day.orders >= goal) remember(tenantId, { goal: goalMark(day.day, goal) });
}
