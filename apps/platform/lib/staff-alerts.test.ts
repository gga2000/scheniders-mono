import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Order } from "@/types/order";

const db = vi.hoisted(() => ({ read: { data: null as unknown, error: null as { message: string } | null } }));
const send = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase-server", () => {
    const query = { select: () => query, eq: () => query, maybeSingle: async () => db.read, insert: async () => ({ error: null }) };
    return { createSupabaseServiceClient: () => ({ from: () => query }) };
});
vi.mock("@/lib/plan-gate", () => ({ shopHasFeature: async () => ({ ok: true, allowed: true }) }));
vi.mock("@/lib/interakt", () => ({ sendStaffAlertMessage: send }));

const { sendNewOrderAlertToStaff } = await import("./staff-alerts");
const order = { order_id: "4261224001" } as Order;

describe("sendNewOrderAlertToStaff", () => {
    let errors: ReturnType<typeof vi.spyOn>;
    beforeEach(() => {
        send.mockReset().mockResolvedValue({ success: true });
        errors = vi.spyOn(console, "error").mockImplementation(() => {});
    });
    afterEach(() => errors.mockRestore());

    it("says so when the numbers could not be read, instead of looking switched off", async () => {
        db.read = { data: null, error: { message: "db down" } };
        expect(await sendNewOrderAlertToStaff(order, "shop-1")).toEqual({ attempted: 0, succeeded: 0, failed: 0 });
        expect(errors).toHaveBeenCalledWith(expect.stringContaining("4261224001"), { message: "db down" });
        expect(send).not.toHaveBeenCalled();
    });

    it("stays quiet when alerts are off", async () => {
        db.read = { data: null, error: null };
        await sendNewOrderAlertToStaff(order, "shop-1");
        expect(errors).not.toHaveBeenCalled();
        expect(send).not.toHaveBeenCalled();
    });

    it("sends to the valid numbers only", async () => {
        db.read = { data: { value: { enabled: true, numbers: [{ phone: "07701234567" }, { phone: "123" }] } }, error: null };
        expect(await sendNewOrderAlertToStaff(order, "shop-1")).toEqual({ attempted: 1, succeeded: 1, failed: 0 });
        expect(send).toHaveBeenCalledWith(order, "9647701234567");
    });
});
