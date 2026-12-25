import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
vi.mock("@/lib/supabase-server", () => ({ createSupabaseServiceClient: () => ({ rpc }) }));
vi.mock("@/lib/auth/resolve-order-caller", () => ({ resolveCaller: vi.fn() }));
vi.mock("@/lib/order-telemetry", () => ({ reportOrderError: vi.fn() }));

import { resolveCaller } from "@/lib/auth/resolve-order-caller";
import { reportOrderError } from "@/lib/order-telemetry";
import { refundTillSaleAction, type TillRefundInput } from "./till";

const USER = "11111111-1111-4111-8111-111111111111";
const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const input: TillRefundInput = {
    sessionId: id(1),
    requestId: id(2),
    orderId: id(3),
    lines: [{ index: 0, quantity: 1 }],
    condition: "sealed",
    reason: null,
    approvalId: null,
};

beforeEach(() => {
    rpc.mockReset();
    vi.mocked(reportOrderError).mockReset();
    vi.mocked(resolveCaller).mockReset().mockResolvedValue({ caller: { userId: USER, tenantId: id(9), role: "employee" } });
});

describe("refundTillSaleAction", () => {
    it("asks as the signed-in person, never as someone the browser names", async () => {
        rpc.mockResolvedValue({ data: { id: id(4), order_id: "RTN-1-1", amount: 25000, replay: false }, error: null });
        const forged = { ...input, p_opened_by: id(8), openedBy: id(8) };
        expect(await refundTillSaleAction(forged, "token")).toEqual({ success: true, orderNumber: "RTN-1-1", amount: 25000 });
        expect(rpc).toHaveBeenCalledWith("till_refund", expect.objectContaining({ p_opened_by: USER, p_lines: [{ original_line: 0, qty: 1 }] }));
    });

    it("refuses without a signed-in person, and bad input, before the database", async () => {
        vi.mocked(resolveCaller).mockResolvedValueOnce({ error: "Unauthorized" });
        expect(await refundTillSaleAction(input, "")).toEqual({ success: false, error: "failed" });
        expect(await refundTillSaleAction({ ...input, lines: [{ index: 0, quantity: -1 }] }, "token")).toEqual({ success: false, error: "failed" });
        expect(rpc).not.toHaveBeenCalled();
    });

    it.each([
        ["till_locked", "locked"],
        ["refund_not_allowed", "not_allowed"],
        ["needs_manager", "needs_manager"],
        ["sale_not_found", "sale_not_found"],
        ["line 0 : 2 unit(s) asked, 1 left to take back", "too_many"],
    ])("words the refusal %s", async (message, error) => {
        rpc.mockResolvedValue({ data: null, error: { message } });
        expect(await refundTillSaleAction(input, "token")).toEqual({ success: false, error });
        expect(reportOrderError).not.toHaveBeenCalled();
    });

    it("passes on what the manager's OK must cover, as the server priced it", async () => {
        rpc.mockResolvedValue({ data: null, error: { message: "needs_manager", details: "22222" } });
        expect(await refundTillSaleAction(input, "token")).toEqual({ success: false, error: "needs_manager", amount: 22222 });
        rpc.mockResolvedValue({ data: null, error: { message: "needs_manager", details: "not a number" } });
        expect(await refundTillSaleAction(input, "token")).toEqual({ success: false, error: "needs_manager" });
    });

    it("reports anything else", async () => {
        rpc.mockResolvedValue({ data: null, error: { message: "deadlock detected" } });
        expect(await refundTillSaleAction(input, "token")).toEqual({ success: false, error: "failed" });
        expect(reportOrderError).toHaveBeenCalledOnce();
    });
});
