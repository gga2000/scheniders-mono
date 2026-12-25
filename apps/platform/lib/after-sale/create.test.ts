import { beforeEach, describe, expect, it, vi } from "vitest";
import { queriesOn, recordingSupabase, resetRecording, respond } from "@/lib/__fixtures__/recording-supabase";

const { assertNotBlocked, TenantBlockedError } = vi.hoisted(() => ({
    assertNotBlocked: vi.fn(),
    TenantBlockedError: class extends Error {},
}));
vi.mock("@/lib/supabase-server", () => ({ createSupabaseServiceClient: () => recordingSupabase }));
vi.mock("@/lib/auth/member-has-permission", () => ({ memberHasPermission: async () => true }));
vi.mock("@/lib/restrictions", () => ({ assertNotBlocked, TenantBlockedError }));
vi.mock("@/lib/tenant", () => ({ canCreateOrder: async () => ({ allowed: true }) }));
vi.mock("@/lib/order-service", () => ({ trackOrderUsage: async () => {} }));
vi.mock("@/lib/order-telemetry", () => ({ reportOrderError: vi.fn() }));

import { createAfterSaleOrder } from "./create";

const id = "0b0e8a52-6d0f-4a5e-9a3e-2f1f5a7b9c11";
const owner = { userId: "u1", tenantId: "t1", role: "admin", actorName: "Ali" };
const refund = { kind: "refund" as const, originalOrderId: id, notes: "customer keeps the cap", lines: [
    { originalLine: 0, qty: 1, expectsBack: true },
    { originalLine: 1, qty: 2, expectsBack: false },
] };

beforeEach(() => {
    resetRecording();
    assertNotBlocked.mockReset();
    respond((q) => ({ data: q.kind === "rpc" ? { id, order_id: "RTN-1" } : null, error: null }));
});

describe("createAfterSaleOrder", () => {
    it("says which piece comes back and which the customer keeps", async () => {
        expect(await createAfterSaleOrder(owner, refund)).toEqual({ success: true, orderId: id, orderNumber: "RTN-1" });
        expect(queriesOn("create_after_sale_order")[0].rpcArgs).toMatchObject({ _tenant_id: "t1", _lines: [
            { original_line: 0, qty: 1, expects_back: true },
            { original_line: 1, qty: 2, expects_back: false },
        ] });
    });

    it("lets only an owner or admin pay for a piece that stays with the customer", async () => {
        expect(await createAfterSaleOrder({ ...owner, role: "employee" }, refund)).toMatchObject({ success: false });
        expect(queriesOn("create_after_sale_order")).toEqual([]);
    });

    it("makes nothing for a paused store", async () => {
        assertNotBlocked.mockRejectedValue(new TenantBlockedError("paused"));
        expect(await createAfterSaleOrder(owner, refund)).toEqual({ success: false, error: "paused" });
        expect(queriesOn("create_after_sale_order")).toEqual([]);
    });
});
