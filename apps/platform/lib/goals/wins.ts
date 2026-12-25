import { z } from "zod";
import type { MonthGoal } from "./month-goal";
import type { MonthRun } from "./month-run";
import { recordWins, type RecordWin, type ShopRecords } from "./records";
import type { FirstOrder, ShopDay } from "./shop-day";

/** Something worth stopping for. One is shown at a time, the rarest first. */
export type Win =
    | { kind: "first"; order: FirstOrder }
    | { kind: "month"; goal: MonthGoal; run: MonthRun; day: string }
    | { kind: "goal"; day: ShopDay; goal: number; at: string }
    | RecordWin;

/** What this device has already celebrated, by shop. */
const seenSchema = z.object({
    first: z.boolean().optional(),
    /** The day and the goal that were celebrated: «2026-12-24:20». */
    goal: z.string().optional(),
    /** The month and its goal: «2026-12:orders:640». */
    month: z.string().optional(),
    /** The highest stage of the shop's road that was celebrated, 1 to 7. */
    stage: z.number().optional(),
    /** The day whose best hour was celebrated. */
    hour: z.string().optional(),
    /** The day that was celebrated as the best of its month, or of all: «2026-12-24:ever». */
    day: z.string().optional(),
    /** The Saturday of the week whose best day was shown. */
    week: z.string().optional(),
});
export type SeenWins = z.infer<typeof seenSchema>;

const goalMark = (day: string, goal: number): string => `${day}:${goal}`;
const monthMark = (day: string, { kind, amount }: MonthGoal): string => `${day.slice(0, 7)}:${kind}:${amount}`;
const isMet = ({ goal, run }: MonthClimbing): boolean => run.days.reduce((all, n) => all + n, 0) >= goal.amount;

/** The month's goal and how far the month has come. */
export interface MonthClimbing {
    goal: MonthGoal;
    run: MonthRun;
}

const EVER = ":ever";

function isSeen(win: RecordWin, seen: SeenWins): boolean {
    if (win.kind === "hour") return seen.hour === win.day;
    if (win.kind === "week") return seen.week === win.week;
    // The best day of its month can still become the best of all.
    return seen.day === win.day + EVER || (seen.day === win.day && !win.ever);
}

/** `records` and `month` stay out until they are read, and where only the day itself is celebrated. */
export function nextWin(day: ShopDay, seen: SeenWins, records?: ShopRecords, month?: MonthClimbing | null): Win | null {
    if (day.first_order && !seen.first) return { kind: "first", order: day.first_order };
    if (month && isMet(month) && seen.month !== monthMark(day.day, month.goal)) return { kind: "month", ...month, day: day.day };
    if (day.goal !== null && day.reached_at && seen.goal !== goalMark(day.day, day.goal)) {
        return { kind: "goal", day, goal: day.goal, at: day.reached_at };
    }
    return (records && recordWins(records, day).find((win) => !isSeen(win, seen))) ?? null;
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

function markOf(win: Win): SeenWins {
    switch (win.kind) {
        case "first": return { first: true };
        case "goal": return { goal: goalMark(win.day.day, win.goal) };
        case "month": return { month: monthMark(win.day, win.goal) };
        case "hour": return { hour: win.day };
        case "day": return { day: win.ever ? win.day + EVER : win.day };
        case "week": return { week: win.week };
    }
}

/** Two wins of the same minute come apart, so each is a moment and not a queue. */
const APART_MS = 45_000;
let lastWinAt = -Infinity;

/** Whether the last win is far enough behind for another. */
export const isTimeForWin = (now: number): boolean => now - lastWinAt >= APART_MS;

export function rememberWin(tenantId: string, win: Win, now: number): void {
    lastWinAt = now;
    remember(tenantId, markOf(win));
}

/** A stage is celebrated in the middle of Home (shop-road-slot.tsx), not among the cards. */
export function rememberStage(tenantId: string, stage: number, now: number): void {
    lastWinAt = now;
    remember(tenantId, { stage });
}

/** A goal set at or under what has already come in is not a win: it was never worked for. */
export function skipGoalAlreadyMet(tenantId: string, day: ShopDay, goal: number): void {
    if (day.orders >= goal) remember(tenantId, { goal: goalMark(day.day, goal) });
}

/** The same for a month's goal. */
export function skipMonthAlreadyMet(tenantId: string, day: string, month: MonthClimbing): void {
    if (isMet(month)) remember(tenantId, { month: monthMark(day, month.goal) });
}
