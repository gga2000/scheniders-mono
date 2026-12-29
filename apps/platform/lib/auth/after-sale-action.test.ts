import { describe, it, expect, vi, beforeEach } from "vitest";

// createAfterSaleOrderAction calls create_after_sale_order with the service
// role, so the tenant must come from the session and the keep-the-item rule
// must hold here, not only in the sheet. Lives under lib/ because vitest
// collects app/api and lib, not app/actions.

vi.mock("@/lib/auth/resolve-order-caller", () => ({ resolveCaller: vi.fn() }));
// The store's permission rule, as member_has_permission answers it: role
// defaults, unless a test switches the permission off for the caller.
vi.mock("@/lib/auth/member-has-permission", () => ({
    memberHasPermission: vi.fn(async (member: { role: string }) => member.role !== "viewer"),
}));
vi.mock("@/lib/supabase-server", () => ({ createSupabaseServiceClient: vi.fn() }));
vi.mock("@/lib/restrictions", () => ({
    assertNotBlocked: vi.fn(async () => undefined),
    TenantBlockedError: class extends Error {},
}));

vi.mock("@/lib/tenant", () => ({ canCreateOrder: vi.fn() }));
vi.mock("@/lib/order-service", () => ({ trackOrderUsage: vi.fn(async () => undefined) }));
vi.mock("@/lib/order-telemetry", () => ({ reportOrderError: vi.fn() }));

import { createAfterSaleOrderAction, receiveAfterSaleItemAction, undoReceiveAfterSaleItemAction } from "@/app/actions/after-sale";
import { canCreateOrder } from "@/lib/tenant";
import { trackOrderUsage } from "@/lib/order-service";
import { resolveCaller } from "@/lib/auth/resolve-order-caller";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { memberHasPermission } from "@/lib/auth/member-has-permission";

const ORIGINAL = "11111111-1111-4111-8111-111111111111";
const CHILD = "22222222-2222-4222-8222-222222222222";

const REQUEST = "33333333-3333-4333-8333-333333333333";

const rpc = vi.fn();
let rows: Record<string, unknown> = {};

function asRole(role: string) {
    vi.mocked(resolveCaller).mockResolvedValue({ caller: { userId: "u1", tenantId: "tenant-a", role } });
}

beforeEach(() => {
    vi.mocked(canCreateOrder).mockReset().mockResolvedValue({ allowed: true });
    vi.mocked(trackOrderUsage).mockClear();
    rpc.mockReset().mockResolvedValue({ data: { id: CHILD, order_id: "RTN-3951-2" }, error: null });
    rows = {
        user_profiles: { display_name: "Ali" },
        tenants: { settings: { after_sale: { refund_courier_note: "Check the bottle before paying" } } },
    };
    const from = (table: string) => {
        const chain = {
            select: () => chain,
            eq: () => chain,
            maybeSingle: async () => ({ data: rows[table] ?? null, error: null }),
        };
        return chain;
    };
    vi.mocked(createSupabaseServiceClient).mockReturnValue({ rpc, from } as never);
});

describe("createAfterSaleOrderAction", () => {
    it("creates a refund in the caller's own tenant", async () => {
        asRole("employee");
        const result = await createAfterSaleOrderAction(
            { kind: "refund", originalOrderId: ORIGINAL, lines: [{ originalLine: 0, qty: 1 }] },
            "token",
        );
        expect(result).toEqual({ success: true, orderId: CHILD, orderNumber: "RTN-3951-2" });
        expect(rpc).toHaveBeenCalledWith("create_after_sale_order", expect.objectContaining({
            _tenant_id: "tenant-a",
            _kind: "refund",
            _lines: [{ original_line: 0, qty: 1, expects_back: true }],
            _fee_kept: null,
            _notes: "Check the bottle before paying",
            _changed_by_name: "Ali",
        }));
    });

    it("answers a repeated save from the first one, even with the plan's limit reached", async () => {
        asRole("employee");
        vi.mocked(canCreateOrder).mockResolvedValue({ allowed: false, reason: "Order limit reached" });
        rows.write_requests = { result: { id: CHILD, order_id: "RTN-3951-2" } };
        const result = await createAfterSaleOrderAction(
            { requestId: REQUEST, kind: "refund", originalOrderId: ORIGINAL, lines: [{ originalLine: 0, qty: 1 }] },
            "token",
        );
        expect(result).toEqual({ success: true, orderId: CHILD, orderNumber: "RTN-3951-2" });
        expect(rpc).not.toHaveBeenCalled();
    });

    it("saves a first try under its request id", async () => {
        asRole("employee");
        await createAfterSaleOrderAction(
            { requestId: REQUEST, kind: "refund", originalOrderId: ORIGINAL, lines: [{ originalLine: 0, qty: 1 }] },
            "token",
        );
        expect(rpc).toHaveBeenCalledWith(
            "create_after_sale_order_once",
            expect.objectContaining({ _request_id: REQUEST, _tenant_id: "tenant-a" }),
        );
    });

    it("refuses a keep-the-item refund from an employee", async () => {
        asRole("employee");
        const result = await createAfterSaleOrderAction(
            { kind: "refund", originalOrderId: ORIGINAL, lines: [{ originalLine: 0, qty: 1, expectsBack: false }], notes: "damaged in transit" },
            "token",
        );
        expect(result.success).toBe(false);
        expect(rpc).not.toHaveBeenCalled();
    });

    it("requires a note when the customer keeps the item", async () => {
        asRole("admin");
        const result = await createAfterSaleOrderAction(
            { kind: "refund", originalOrderId: ORIGINAL, lines: [{ originalLine: 0, qty: 1, expectsBack: false }] },
            "token",
        );
        expect(result.success).toBe(false);
        expect(rpc).not.toHaveBeenCalled();
    });

    it("leaves the courier instruction off when nothing is picked up", async () => {
        asRole("admin");
        await createAfterSaleOrderAction(
            { kind: "refund", originalOrderId: ORIGINAL, lines: [{ originalLine: 0, qty: 1, expectsBack: false }], notes: "Gift for a late order" },
            "token",
        );
        expect(rpc).toHaveBeenCalledWith("create_after_sale_order", expect.objectContaining({ _notes: "Gift for a late order" }));
    });

    it("refuses viewers", async () => {
        asRole("viewer");
        const result = await createAfterSaleOrderAction(
            { kind: "refund", originalOrderId: ORIGINAL, lines: [{ originalLine: 0, qty: 1 }] },
            "token",
        );
        expect(result.success).toBe(false);
        expect(rpc).not.toHaveBeenCalled();
    });

    it("refuses an employee whose orders.create the store switched off", async () => {
        asRole("employee");
        vi.mocked(memberHasPermission).mockResolvedValueOnce(false);
        const result = await createAfterSaleOrderAction(
            { kind: "refund", originalOrderId: ORIGINAL, lines: [{ originalLine: 0, qty: 1 }] },
            "token",
        );
        expect(result.success).toBe(false);
        expect(memberHasPermission).toHaveBeenCalledWith(expect.objectContaining({ userId: "u1", tenantId: "tenant-a" }), "orders.create");
        expect(rpc).not.toHaveBeenCalled();
    });

    it("charges the wallet and counts usage like a normal order", async () => {
        asRole("employee");
        await createAfterSaleOrderAction(
            { kind: "replacement", originalOrderId: ORIGINAL, lines: [{ originalLine: 0, qty: 1 }] },
            "token",
        );
        expect(trackOrderUsage).toHaveBeenCalledWith("tenant-a", expect.anything());
    });

    it("refuses when the plan's order limit is reached, before creating anything", async () => {
        asRole("admin");
        vi.mocked(canCreateOrder).mockResolvedValue({ allowed: false, reason: "Monthly order limit reached" });
        const result = await createAfterSaleOrderAction(
            { kind: "refund", originalOrderId: ORIGINAL, lines: [{ originalLine: 0, qty: 1 }] },
            "token",
        );
        expect(result).toEqual({ success: false, error: "Monthly order limit reached" });
        expect(rpc).not.toHaveBeenCalled();
        expect(trackOrderUsage).not.toHaveBeenCalled();
    });
});

describe("receiveAfterSaleItemAction", () => {
    const ITEM = "33333333-3333-4333-8333-333333333333";

    it("records the condition in the caller's own tenant", async () => {
        asRole("employee");
        rpc.mockResolvedValue({ data: {}, error: null });
        const result = await receiveAfterSaleItemAction({ itemId: ITEM, condition: "damaged" }, "token");
        expect(result).toEqual({ success: true, counted: true });
        expect(rpc).toHaveBeenCalledWith("receive_after_sale_item", {
            _tenant_id: "tenant-a",
            _item_id: ITEM,
            _condition: "damaged",
            _note: null,
            _received_by: "Ali",
        });
    });

    it.each([
        ["its size is still there", { variant_id: "v1", product_id: "p1" }, { product_variants: { id: "v1" } }, true],
        ["its size was deleted", { variant_id: "v1", product_id: "p1" }, { products: { id: "p1" } }, false],
        ["it was never linked to a product", { variant_id: null, product_id: null }, {}, false],
    ])("says whether a sealed piece was counted: %s", async (_name, line, places, counted) => {
        asRole("employee");
        Object.assign(rows, places);
        rpc.mockResolvedValue({ data: line, error: null });
        expect(await receiveAfterSaleItemAction({ itemId: ITEM, condition: "sealed" }, "token")).toEqual({ success: true, counted });
    });

    it("refuses viewers", async () => {
        asRole("viewer");
        const result = await receiveAfterSaleItemAction({ itemId: ITEM, condition: "sealed" }, "token");
        expect(result.success).toBe(false);
        expect(rpc).not.toHaveBeenCalled();
    });

    it("refuses an employee whose orders.edit the store switched off", async () => {
        asRole("employee");
        vi.mocked(memberHasPermission).mockResolvedValueOnce(false);
        const result = await receiveAfterSaleItemAction({ itemId: ITEM, condition: "sealed" }, "token");
        expect(result.success).toBe(false);
        expect(memberHasPermission).toHaveBeenCalledWith(expect.anything(), "orders.edit");
        expect(rpc).not.toHaveBeenCalled();
    });

    it("refuses an unknown condition", async () => {
        asRole("admin");
        const result = await receiveAfterSaleItemAction({ itemId: ITEM, condition: "lost" as never }, "token");
        expect(result.success).toBe(false);
        expect(rpc).not.toHaveBeenCalled();
    });

    it("passes a database refusal back", async () => {
        asRole("admin");
        rpc.mockResolvedValue({ data: null, error: { message: "this line was already received" } });
        const result = await receiveAfterSaleItemAction({ itemId: ITEM, condition: "sealed" }, "token");
        expect(result).toEqual({ success: false, error: "this line was already received" });
    });
});

describe("undoReceiveAfterSaleItemAction", () => {
    const ITEM = "33333333-3333-4333-8333-333333333333";

    it("puts a line back in waiting in the caller's own tenant, signed by them", async () => {
        asRole("employee");
        rpc.mockResolvedValue({ data: {}, error: null });
        expect(await undoReceiveAfterSaleItemAction({ itemId: ITEM }, "token")).toEqual({ success: true });
        expect(memberHasPermission).toHaveBeenCalledWith(expect.anything(), "orders.edit");
        expect(rpc).toHaveBeenCalledWith("undo_receive_after_sale_item", { _tenant_id: "tenant-a", _item_id: ITEM, _undone_by: "Ali" });
    });

    it.each(["viewer", "employee"] as const)("refuses a %s who may not change orders", async (role) => {
        asRole(role);
        if (role === "employee") vi.mocked(memberHasPermission).mockResolvedValueOnce(false);
        expect((await undoReceiveAfterSaleItemAction({ itemId: ITEM }, "token")).success).toBe(false);
        expect(rpc).not.toHaveBeenCalled();
    });

    it("passes a database refusal back", async () => {
        asRole("admin");
        rpc.mockResolvedValue({ data: null, error: { message: "this line is not received" } });
        expect(await undoReceiveAfterSaleItemAction({ itemId: ITEM }, "token")).toEqual({ success: false, error: "this line is not received" });
    });
});
