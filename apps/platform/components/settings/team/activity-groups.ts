import type { ActivityLogEntry } from "@/lib/activity-logger";
import { toBaghdadDayKey } from "@/lib/order-window";

/** One line of the feed: the newest entry, and how many the line stands for. */
export interface FeedLine {
    log: ActivityLogEntry;
    times: number;
}

export interface FeedDay {
    /** The Baghdad day, YYYY-MM-DD. */
    day: string;
    lines: FeedLine[];
}

/**
 * The feed (newest first) by Baghdad day. The same person signing in again and
 * again with nothing in between is one line with a count, so sign-ins do not
 * push the real work off the list.
 */
export function groupActivity(logs: readonly ActivityLogEntry[]): FeedDay[] {
    const days: FeedDay[] = [];
    for (const log of logs) {
        const day = toBaghdadDayKey(log.created_at) ?? "";
        let current = days.at(-1);
        if (current?.day !== day) {
            current = { day, lines: [] };
            days.push(current);
        }
        const last = current.lines.at(-1);
        if (last && log.action === "user.login" && last.log.action === log.action && last.log.user_email === log.user_email) last.times += 1;
        else current.lines.push({ log, times: 1 });
    }
    return days;
}
