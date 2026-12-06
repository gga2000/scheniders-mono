import { describe, it, expect } from "vitest";
import {
    AUTOMATION_SENDER_NAME,
    BOT_AVATAR,
    automationFollowUpStamp,
    followUpStamp,
    senderDisplayName,
} from "./follow-up-state";

describe("followUpStamp", () => {
    const at = new Date("2026-10-14T09:00:00.000Z");

    it("writes all four columns together, so an earlier sender is never left behind", () => {
        expect(followUpStamp({ name: "علي", avatar: "https://example.com/ali.png" }, "manual", at)).toEqual({
            last_followup_by_name: "علي",
            last_followup_by_avatar: "https://example.com/ali.png",
            last_followup_at: "2026-10-14T09:00:00.000Z",
            last_followup_type: "manual",
        });
    });

    it("clears the avatar explicitly when the sender has none", () => {
        expect(followUpStamp({ name: "علي" }, "reminder", at).last_followup_by_avatar).toBeNull();
        expect(followUpStamp({ name: "علي", avatar: "" }, "reminder", at).last_followup_by_avatar).toBeNull();
    });

    it("marks automation with the bot sentinel", () => {
        const stamp = automationFollowUpStamp("confirmation", at);
        expect(stamp.last_followup_by_name).toBe(AUTOMATION_SENDER_NAME);
        expect(stamp.last_followup_by_avatar).toBe(BOT_AVATAR);
    });
});

describe("senderDisplayName", () => {
    it("prefers the display name, then the email", () => {
        expect(senderDisplayName({ display_name: " علي " }, "ali@example.com")).toBe("علي");
        expect(senderDisplayName({ display_name: "  " }, "ali@example.com")).toBe("ali@example.com");
        expect(senderDisplayName(null, null)).toBeUndefined();
    });
});
