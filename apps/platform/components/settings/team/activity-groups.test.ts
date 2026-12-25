import { expect, it } from "vitest";
import type { ActivityLogEntry } from "@/lib/activity-logger";
import { groupActivity } from "./activity-groups";

const log = (id: string, action: string, user_email: string, created_at: string) => ({ id, action, user_email, created_at }) as ActivityLogEntry;

it("groups by Baghdad day and folds one person's sign-ins in a row, nothing else", () => {
    const days = groupActivity([
        log("1", "user.login", "a@x", "2026-12-24T10:00:00Z"),
        log("2", "user.login", "a@x", "2026-12-24T09:00:00Z"),
        log("3", "order.edit", "a@x", "2026-12-24T08:00:00Z"),
        log("4", "order.edit", "a@x", "2026-12-24T07:00:00Z"),
        log("5", "user.login", "b@x", "2026-12-24T06:00:00Z"),
        // 21:30 UTC on the 23rd is already the 24th in Baghdad.
        log("6", "user.login", "a@x", "2026-12-23T21:30:00Z"),
        log("7", "user.login", "a@x", "2026-12-23T20:00:00Z"),
    ]);
    expect(days.map((d) => [d.day, d.lines.map((l) => [l.log.id, l.times])])).toEqual([
        ["2026-12-24", [["1", 2], ["3", 1], ["4", 1], ["5", 1], ["6", 1]]],
        ["2026-12-23", [["7", 1]]],
    ]);
});
