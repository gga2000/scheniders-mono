import { describe, expect, it } from "vitest";
import {
    buildFeedSections,
    countBellUnread,
    firstUnreadBoundary,
    statusGroupKey,
} from "@/lib/notification-feed-sections";
import type { FeedNotification } from "@/hooks/use-notification-feed";
import { notificationKind } from "@/lib/notification-kinds";

const NOW = new Date("2026-10-03T12:00:00");

const at = (iso: string): string => new Date(iso).toISOString();

/** A test line with the kind and order fields the feed adds (lib/notification-kinds.ts). */
const withKind = (n: Omit<FeedNotification, "kind" | "order"> & Partial<Pick<FeedNotification, "kind" | "order">>): FeedNotification => ({
    ...n,
    kind: n.kind ?? notificationKind(n.type, n.category),
    order: n.order ?? null,
});

const note = (over: Partial<FeedNotification> & { id: string; created_at: string }): FeedNotification => withKind({
    type: "order.updated",
    category: "orders",
    actor_name: "Automation",
    actor_avatar: "bot",
    entity_type: "order",
    entity_id: "o1",
    entity_label: "#7421",
    payload: {},
    priority: "normal",
    group_key: null,
    is_read: true,
    ...over,
});

describe("buildFeedSections", () => {
    it("splits the feed by local calendar day", () => {
        const sections = buildFeedSections(
            [
                note({ id: "a", created_at: at("2026-10-03T11:00:00") }),
                note({ id: "b", created_at: at("2026-10-03T09:00:00") }),
                note({ id: "c", created_at: at("2026-10-02T23:00:00") }),
                note({ id: "d", created_at: at("2026-09-28T10:00:00") }),
            ],
            NOW,
        );

        expect(sections.map((s) => s.bucket)).toEqual(["today", "yesterday", "earlier"]);
        expect(sections[0].groups.map((g) => g.head.id)).toEqual(["a", "b"]);
        expect(sections[2].key).toBe("2026-09-28");
    });

    it("folds runs that share a group key", () => {
        const sections = buildFeedSections(
            [
                note({ id: "a", created_at: at("2026-10-03T11:00:00"), group_key: "order:1" }),
                note({ id: "b", created_at: at("2026-10-03T10:30:00"), group_key: "order:1" }),
                note({ id: "c", created_at: at("2026-10-03T10:00:00"), group_key: "order:1" }),
            ],
            NOW,
        );

        expect(sections[0].groups).toHaveLength(1);
        expect(sections[0].groups[0].head.id).toBe("a");
        expect(sections[0].groups[0].rest.map((n) => n.id)).toEqual(["b", "c"]);
    });

    it("does not fold across an unrelated entry in between", () => {
        const sections = buildFeedSections(
            [
                note({ id: "a", created_at: at("2026-10-03T11:00:00"), group_key: "order:1" }),
                note({ id: "x", created_at: at("2026-10-03T10:45:00"), group_key: "order:2" }),
                note({ id: "b", created_at: at("2026-10-03T10:30:00"), group_key: "order:1" }),
            ],
            NOW,
        );

        expect(sections[0].groups.map((g) => g.head.id)).toEqual(["a", "x", "b"]);
    });

    it("keeps a group's key stable when a newer entry folds into it", () => {
        const existing = [
            note({ id: "a", created_at: at("2026-10-03T11:00:00"), group_key: "order:1" }),
            note({ id: "b", created_at: at("2026-10-03T10:30:00"), group_key: "order:1" }),
        ];
        const before = buildFeedSections(existing, NOW)[0].groups[0];

        const after = buildFeedSections(
            [note({ id: "new", created_at: at("2026-10-03T11:30:00"), group_key: "order:1" }), ...existing],
            NOW,
        )[0].groups[0];

        // The head changed — the React key must not, or the row remounts and jumps.
        expect(after.head.id).toBe("new");
        expect(after.key).toBe(before.key);
        expect(after.key).toBe("b");
    });

    it("counts unread per day and marks a folded group unread from any member", () => {
        const sections = buildFeedSections(
            [
                note({ id: "a", created_at: at("2026-10-03T11:00:00"), group_key: "order:1" }),
                note({
                    id: "b",
                    created_at: at("2026-10-03T10:30:00"),
                    group_key: "order:1",
                    is_read: false,
                }),
                note({ id: "c", created_at: at("2026-10-02T10:00:00"), is_read: false }),
            ],
            NOW,
        );

        expect(sections[0].groups[0].unread).toBe(true);
        expect(sections[0].unread).toBe(1);
        expect(sections[1].unread).toBe(1);
    });

    it("drops entries with an unparseable timestamp rather than inventing a day", () => {
        const sections = buildFeedSections(
            [
                note({ id: "bad", created_at: "not a date" }),
                note({ id: "good", created_at: at("2026-10-03T11:00:00") }),
            ],
            NOW,
        );

        expect(sections).toHaveLength(1);
        expect(sections[0].groups.map((g) => g.head.id)).toEqual(["good"]);
    });
});

describe("firstUnreadBoundary", () => {
    it("marks the first unread group when something read sits above it", () => {
        const sections = buildFeedSections(
            [
                note({ id: "a", created_at: at("2026-10-03T11:00:00") }),
                note({ id: "b", created_at: at("2026-10-03T10:00:00"), is_read: false }),
            ],
            NOW,
        );

        expect(firstUnreadBoundary(sections)).toBe("b");
    });

    it("stays null when the unread run starts at the top — there is no boundary", () => {
        const sections = buildFeedSections(
            [
                note({ id: "a", created_at: at("2026-10-03T11:00:00"), is_read: false }),
                note({ id: "b", created_at: at("2026-10-03T10:00:00") }),
            ],
            NOW,
        );

        expect(firstUnreadBoundary(sections)).toBeNull();
    });

    it("finds a boundary that falls in a later day section", () => {
        const sections = buildFeedSections(
            [
                note({ id: "a", created_at: at("2026-10-03T11:00:00") }),
                note({ id: "b", created_at: at("2026-10-02T10:00:00"), is_read: false }),
            ],
            NOW,
        );

        expect(firstUnreadBoundary(sections)).toBe("b");
    });

    it("stays null when everything is read", () => {
        const sections = buildFeedSections(
            [note({ id: "a", created_at: at("2026-10-03T11:00:00") })],
            NOW,
        );

        expect(firstUnreadBoundary(sections)).toBeNull();
    });
});

describe("status changes grouped by hour, person and new status", () => {
    const status = (id: string, iso: string, over: Partial<FeedNotification> = {}) =>
        note({
            id,
            type: "order.status_changed",
            created_at: at(iso),
            entity_id: id,
            group_key: `order:${id}`,
            actor_name: "noor",
            payload: { old_status: "new", new_status: "confirmed" },
            ...over,
        });

    it("folds one person's changes to one status within an hour, around other alerts", () => {
        const sections = buildFeedSections(
            [
                status("a", "2026-10-03T09:50:00"),
                note({ id: "x", type: "order.created", created_at: at("2026-10-03T09:40:00") }),
                status("b", "2026-10-03T09:30:00"),
                status("c", "2026-10-03T09:05:00"),
                status("d", "2026-10-03T08:55:00"),
            ],
            NOW,
        );
        const groups = sections[0].groups;
        expect(groups.map((g) => g.head.id)).toEqual(["a", "x", "d"]);
        expect(groups[0].rest.map((n) => n.id)).toEqual(["b", "c"]);
        expect(groups[0].statusHour).toBeInstanceOf(Date);
        expect(groups[1].statusHour).toBeUndefined();
    });

    it("keeps another person, or another new status, on its own line", () => {
        const sections = buildFeedSections(
            [
                status("a", "2026-10-03T09:50:00"),
                status("b", "2026-10-03T09:40:00", { actor_name: "Automation" }),
                status("c", "2026-10-03T09:30:00", { payload: { old_status: "confirmed", new_status: "cancelled" } }),
                status("d", "2026-10-03T09:20:00"),
            ],
            NOW,
        );
        const groups = sections[0].groups;
        expect(groups.map((g) => g.head.id)).toEqual(["a", "b", "c"]);
        expect(groups[0].rest.map((n) => n.id)).toEqual(["d"]);
        expect(statusGroupKey(groups[0].head)).not.toBe(statusGroupKey(groups[1].head));
    });

    it("keys the group by hour, person and status, so older pages loading in keep it in place", () => {
        const first = buildFeedSections([status("a", "2026-10-03T09:50:00"), status("b", "2026-10-03T09:30:00")], NOW);
        const more = buildFeedSections(
            [status("a", "2026-10-03T09:50:00"), status("b", "2026-10-03T09:30:00"), status("c", "2026-10-03T09:01:00")],
            NOW,
        );
        expect(more[0].groups[0].key).toBe(first[0].groups[0].key);
    });

    it("counts an unread group once in the day's number", () => {
        const sections = buildFeedSections(
            [
                status("a", "2026-10-03T09:50:00", { is_read: false }),
                status("b", "2026-10-03T09:30:00", { is_read: false }),
                note({ id: "x", type: "order.created", created_at: at("2026-10-03T09:40:00"), is_read: false }),
            ],
            NOW,
        );
        expect(sections[0].unread).toBe(2);
    });
});

describe("countBellUnread", () => {
    it("counts unread new orders, needs-you and team lines, never status changes or your own", () => {
        const items = [
            note({ id: "a", type: "order.status_changed", created_at: at("2026-10-03T09:50:00"), is_read: false }),
            note({ id: "x", type: "order.created", created_at: at("2026-10-03T09:40:00"), is_read: false }),
            note({ id: "y", type: "order.created", created_at: at("2026-10-03T09:41:00"), is_read: true }),
            note({ id: "z", type: "order.created", created_at: at("2026-10-03T09:42:00"), is_read: false, actor_name: "Ali" }),
            note({ id: "s", type: "inventory.out_of_stock", category: "inventory", created_at: at("2026-10-03T09:43:00"), is_read: false }),
            note({ id: "m", type: "chat.mention", category: "chat", created_at: at("2026-10-03T09:44:00"), is_read: false, actor_name: "noor" }),
        ];
        expect(countBellUnread(items, "Ali")).toBe(3);
        expect(countBellUnread(items, null)).toBe(4);
    });
});
