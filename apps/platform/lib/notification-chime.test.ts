import { describe, expect, it } from "vitest";
import {
    soundUrlFor,
    isWithinQuietHours,
    minutesOfDay,
    shouldChime,
} from "@/lib/notification-chime";
import type { QuietHours } from "@/hooks/use-notification-settings";
import { resolveSwitches, type SwitchPrefs } from "@/lib/notification-switches";

const defaults: SwitchPrefs = resolveSwitches([]);
const noQuiet: QuietHours = { enabled: false, start: 1320, end: 420 };

const input = (over: Partial<Parameters<typeof shouldChime>[0]> = {}) =>
    shouldChime({
        type: "order.created",
        category: "orders",
        isOwnAction: false,
        prefs: defaults,
        quietHours: noQuiet,
        nowMinutes: 12 * 60,
        ...over,
    });

describe("minutesOfDay", () => {
    it("counts from local midnight", () => {
        expect(minutesOfDay(new Date(2026, 9, 4, 0, 0))).toBe(0);
        expect(minutesOfDay(new Date(2026, 9, 4, 22, 30))).toBe(1350);
    });
});

describe("isWithinQuietHours", () => {
    const wrapping: QuietHours = { enabled: true, start: 1320, end: 420 }; // 22:00 → 07:00

    it("is never inside the window when quiet hours are off", () => {
        expect(isWithinQuietHours(0, { ...wrapping, enabled: false })).toBe(false);
    });

    it("covers both sides of midnight for a wrapping window", () => {
        expect(isWithinQuietHours(1380, wrapping)).toBe(true); // 23:00
        expect(isWithinQuietHours(60, wrapping)).toBe(true); //  01:00
        expect(isWithinQuietHours(720, wrapping)).toBe(false); // 12:00
    });

    it("includes the start minute and excludes the end minute", () => {
        expect(isWithinQuietHours(1320, wrapping)).toBe(true);
        expect(isWithinQuietHours(420, wrapping)).toBe(false);
    });

    it("handles a same-day window", () => {
        const daytime: QuietHours = { enabled: true, start: 540, end: 1020 }; // 09:00 → 17:00
        expect(isWithinQuietHours(600, daytime)).toBe(true);
        expect(isWithinQuietHours(1100, daytime)).toBe(false);
        expect(isWithinQuietHours(300, daytime)).toBe(false);
    });

    it("treats a zero-length window as no window, not as silence forever", () => {
        expect(isWithinQuietHours(600, { enabled: true, start: 600, end: 600 })).toBe(false);
    });
});

describe("shouldChime", () => {
    it("sounds for someone else's new order", () => {
        expect(input()).toBe(true);
    });

    it("stays silent when the kind's computer switch is off", () => {
        expect(input({ prefs: resolveSwitches([{ category: "new_orders", push: false, phone: null }]) })).toBe(false);
    });

    it("follows the changes switch for status moves and delivery news", () => {
        const off = resolveSwitches([{ category: "changes", push: false, phone: null }]);
        expect(input({ type: "order.status_changed", prefs: off })).toBe(false);
        expect(input({ type: "prime.delivered", category: "delivery", prefs: off })).toBe(false);
        expect(input({ type: "order.status_changed" })).toBe(true);
    });

    it("stays silent for the reader's own action", () => {
        expect(input({ isOwnAction: true })).toBe(false);
    });

    it("stays silent inside quiet hours", () => {
        expect(input({
            quietHours: { enabled: true, start: 1320, end: 420 },
            nowMinutes: 1380,
        })).toBe(false);
    });

    it("keeps money quiet on the computer until someone turns it on", () => {
        expect(input({ type: "billing.renewed", category: "finance" })).toBe(false);
    });
});

describe("soundUrlFor", () => {
    const pick = (type: string, payload: Record<string, unknown> = {}) =>
        soundUrlFor({ type, payload });

    it("plays the new-order sound for a created order", () => {
        expect(pick("order.created")).toBe("/sounds/order.mp3");
    });

    it("plays the cancelled sound for any change to cancelled", () => {
        expect(pick("order.status_changed", { new_status: "cancelled" })).toBe("/sounds/order-cancelled.mp3");
        expect(pick("order.bulk_status_changed", { new_status: "cancelled" })).toBe("/sounds/order-cancelled.mp3");
    });

    it("plays the confirmation sound for any change to confirmed", () => {
        expect(pick("order.status_changed", { new_status: "confirmed" })).toBe("/sounds/order-confirm.mp3");
        expect(pick("order.bulk_status_changed", { new_status: "confirmed" })).toBe("/sounds/order-confirm.mp3");
    });

    it("plays the change sound for other status moves and edits", () => {
        expect(pick("order.status_changed", { new_status: "shipped" })).toBe("/sounds/change.mp3");
        expect(pick("order.updated")).toBe("/sounds/change.mp3");
    });

    it("plays the message sound for chat events", () => {
        expect(pick("chat.message")).toBe("/sounds/message.mp3");
        expect(pick("chat.mention")).toBe("/sounds/message.mp3");
    });

    it("plays the fallback sound for anything else", () => {
        expect(pick("inventory.low_stock")).toBe("/sounds/others.mp3");
    });
});
