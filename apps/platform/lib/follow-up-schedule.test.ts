import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const scheduleFollowUp = vi.fn(async () => true);
vi.mock("@/lib/qstash", () => ({ scheduleFollowUp }));

const { scheduleFollowUpAfterConfirmation } = await import("./follow-up-schedule");

const ORDER_ID = "38413024-0000-4000-8000-000000000001";
const SHOP = { enabled: true, reminder_enabled: true, reminder_delay_hours: 6, discount_enabled: true, discount_delay_hours: 4 };

describe("scheduleFollowUpAfterConfirmation", () => {
    beforeEach(() => {
        vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://app.example.test");
        vi.useFakeTimers();
        scheduleFollowUp.mockClear();
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllEnvs();
    });

    it("queues the reminder the shop's hours after a confirmation sent right after the order", async () => {
        // 10:10 AM Baghdad: the reminder falls at 4:10 PM, inside the window.
        vi.setSystemTime(new Date("2026-12-08T07:10:20.000Z"));
        const order = { id: ORDER_ID, created_at: "2026-12-08T07:10:17.000Z" };
        await scheduleFollowUpAfterConfirmation(order, SHOP);
        expect(scheduleFollowUp).toHaveBeenCalledWith(ORDER_ID, "reminder", 6 * 3600, "https://app.example.test");
    });

    it("gives the customer the shop's hours after a confirmation sent by hand a day after the order (SCHENIDERS-2X)", async () => {
        // Order 4261208033: placed 8 Dec 10:10Z, the automatic confirmation
        // failed (Interakt 502), the team sent it by hand 9 Dec 07:28:58Z.
        // The reminder went out 2 s later because its clock ran from the order.
        vi.setSystemTime(new Date("2026-12-09T07:28:58.000Z"));
        const order = { id: ORDER_ID, created_at: "2026-12-08T10:10:17.507Z" };
        await scheduleFollowUpAfterConfirmation(order, SHOP);
        expect(scheduleFollowUp).toHaveBeenCalledWith(ORDER_ID, "reminder", 6 * 3600, "https://app.example.test");
    });
});
