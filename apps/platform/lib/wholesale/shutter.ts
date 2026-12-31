import { clockOf } from "@scheniders/shared/wholesale";
import { dayAfter } from "./days";

/** When the shutter that hides the prices goes up again, as the shops are told. It never goes up by itself. */

export const SHUT_FOR = ["half", "hour", "two", "morning"] as const;
export type ShutFor = (typeof SHUT_FOR)[number];

const MINUTE = 60_000;
const MINUTES: Record<Exclude<ShutFor, "morning">, number> = { half: 30, hour: 60, two: 120 };
/** People say 10:35, not 10:33. */
const ROUND = 5 * MINUTE;
/** Whoever is still up at three in the morning means this morning. */
const NIGHT_ENDS = 5;
const OPENS_AT = "09:00:00+03:00";

export function shutUntil(pick: ShutFor, now: Date): Date {
    if (pick !== "morning") return new Date(Math.ceil((now.getTime() + MINUTES[pick] * MINUTE) / ROUND) * ROUND);
    const { day } = clockOf(now.getTime() - NIGHT_ENDS * 60 * MINUTE);
    return new Date(`${dayAfter(day, 1)}T${OPENS_AT}`);
}

/** It comes down again after it was put up by mistake: until the same time, or half an hour from now if that has passed. */
export const shutAgain = (until: string, now: Date): Date => new Date(Math.max(new Date(until).getTime(), shutUntil("half", now).getTime()));
