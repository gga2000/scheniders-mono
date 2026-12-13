import { describe, expect, it } from "vitest";
import {
    DEFAULT_AUTO_SEND_SETTINGS,
    applyAutoSendPatch,
    autoSendPatchSchema,
    firstFollowUpAfterConfirmation,
    parseAutoSendSettings,
} from "./auto-send-settings";

describe("parseAutoSendSettings", () => {
    it("reads a shop that never saved anything as off, with every message on and today's timings", () => {
        expect(parseAutoSendSettings(undefined)).toEqual(DEFAULT_AUTO_SEND_SETTINGS);
        expect(parseAutoSendSettings(null)).toEqual(DEFAULT_AUTO_SEND_SETTINGS);
        expect(DEFAULT_AUTO_SEND_SETTINGS).toMatchObject({ reminder_delay_hours: 6, discount_delay_hours: 4, default_discount_percent: 10 });
    });

    it("keeps an older row's fields and fills the new ones", () => {
        const stored = { enabled: true, reminder_enabled: false, default_discount_percent: 15 };
        expect(parseAutoSendSettings(stored)).toEqual({
            ...DEFAULT_AUTO_SEND_SETTINGS,
            enabled: true,
            reminder_enabled: false,
            default_discount_percent: 15,
        });
    });

    it("drops only the field that is not an allowed value", () => {
        const parsed = parseAutoSendSettings({ enabled: true, reminder_delay_hours: 7, default_discount_percent: 50, reminder_window: { start_hour: 22, end_hour: 8 } });
        expect(parsed.enabled).toBe(true);
        expect(parsed.reminder_delay_hours).toBe(6);
        expect(parsed.default_discount_percent).toBe(10);
        expect(parsed.reminder_window).toEqual(DEFAULT_AUTO_SEND_SETTINGS.reminder_window);
    });
});

describe("autoSendPatchSchema", () => {
    it("takes any one field", () => {
        expect(autoSendPatchSchema.parse({ discount_enabled: false })).toEqual({ discount_enabled: false });
        expect(autoSendPatchSchema.parse({ reminder_delay_hours: 12 })).toEqual({ reminder_delay_hours: 12 });
    });

    it("refuses a time or percent off the menu, and fields it does not know", () => {
        expect(autoSendPatchSchema.safeParse({ reminder_delay_hours: 3 }).success).toBe(false);
        expect(autoSendPatchSchema.safeParse({ discount_delay_hours: 12 }).success).toBe(false);
        expect(autoSendPatchSchema.safeParse({ default_discount_percent: 50 }).success).toBe(false);
        expect(autoSendPatchSchema.safeParse({ tenant_id: "x" }).success).toBe(false);
        expect(autoSendPatchSchema.safeParse({ reminder_window: { start_hour: 20, end_hour: 10 } }).success).toBe(false);
    });
});

describe("applyAutoSendPatch", () => {
    it("changes only the patched field: switching on no longer resets the discount to 10%", () => {
        const stored = { enabled: false, default_discount_percent: 20, reminder_delay_hours: 2 };
        const next = applyAutoSendPatch(stored, { enabled: true });
        expect(next).toMatchObject({ enabled: true, default_discount_percent: 20, reminder_delay_hours: 2 });
    });

    it("keeps keys this version does not know", () => {
        expect(applyAutoSendPatch({ enabled: true, future_flag: "x" }, { discount_enabled: false })).toMatchObject({ future_flag: "x", discount_enabled: false });
    });
});

describe("firstFollowUpAfterConfirmation", () => {
    const confirmed = new Date("2026-12-06T05:00:00.000Z");

    it("queues the reminder at the shop's hours after the confirmation", () => {
        expect(firstFollowUpAfterConfirmation({ ...DEFAULT_AUTO_SEND_SETTINGS, reminder_delay_hours: 2 }, confirmed)).toEqual({
            templateType: "reminder",
            earliest: new Date("2026-12-06T07:00:00.000Z"),
        });
    });

    it("with the reminder off, queues the discount when it would have followed the reminder", () => {
        expect(firstFollowUpAfterConfirmation({ ...DEFAULT_AUTO_SEND_SETTINGS, reminder_enabled: false, discount_delay_hours: 8 }, confirmed)).toEqual({
            templateType: "discount",
            earliest: new Date("2026-12-06T19:00:00.000Z"),
        });
    });

    it("queues nothing when both are off", () => {
        expect(firstFollowUpAfterConfirmation({ ...DEFAULT_AUTO_SEND_SETTINGS, reminder_enabled: false, discount_enabled: false }, confirmed)).toBeNull();
    });
});
