import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LeftChange, OutboxChange } from "./outbox";

const H = vi.hoisted(() => ({
    update: vi.fn(), updateStatus: vi.fn(), create: vi.fn(), insert: vi.fn(), clearDraft: vi.fn(), version: 0,
}));
vi.mock("@/app/actions/orders", () => ({ createOrderAction: H.create }));
vi.mock("@/lib/authed-fetch", () => ({ freshAccessToken: async () => "token" }));
vi.mock("@/lib/insert-once", () => ({ insertWithId: H.insert }));
vi.mock("@/lib/orders/create-order-draft", () => ({ clearCreateOrderDraftOf: H.clearDraft }));
vi.mock("@/lib/repositories/order-repository", () => ({ orderRepository: { update: H.update, updateStatus: H.updateStatus } }));
vi.mock("@/lib/supabase", () => ({
    supabase: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { version: H.version }, error: null }) }) }) }) },
}));
vi.stubGlobal("window", { localStorage: {} });

import { sendLeftChanges } from "./outbox-send";

const NOW = Date.UTC(2026, 11, 24);
const forgotten: string[] = [];
const kept = (change: OutboxChange, label: string, at = NOW): LeftChange => ({
    id: crypto.randomUUID(), at, pageId: "gone", label, change, forget: () => { forgotten.push(label); },
});
const status = (to: "contacted" | "confirmed", label: string, at?: number) =>
    kept({ kind: "orderStatus", orderId: "o1", status: to, expectedVersion: 1 }, label, at);

beforeEach(() => {
    vi.clearAllMocks();
    forgotten.length = 0;
    H.version = 0;
});

describe("sending what a closed page left", () => {
    it("bases a second change to the same order on what the first one made", async () => {
        H.updateStatus.mockResolvedValue({ version: 2 });
        H.version = 3; // the history step raised it once more
        const result = await sendLeftChanges([status("contacted", "a"), status("confirmed", "b")], NOW);
        expect(result).toEqual({ sent: 2, failed: [], interrupted: false });
        expect(H.updateStatus.mock.calls.map((call) => [call[1], call[5]])).toEqual([["contacted", 1], ["confirmed", 3]]);
        expect(forgotten).toEqual(["a", "b"]);
    });

    it("keeps a refund order's reason when its change is sent later", async () => {
        H.updateStatus.mockResolvedValue({ version: 2 });
        await sendLeftChanges([kept({ kind: "orderStatus", orderId: "o1", status: "in_transit", keepReason: true, expectedVersion: 1 }, "a", NOW)], NOW);
        expect(H.updateStatus.mock.calls[0]?.[7]).toBe(true);
    });

    it("keeps the rest when the line drops", async () => {
        H.updateStatus.mockResolvedValueOnce({ version: 2 }).mockRejectedValue(new TypeError("Failed to fetch"));
        const result = await sendLeftChanges([status("contacted", "a"), status("confirmed", "b"), status("contacted", "c")], NOW);
        expect(result).toMatchObject({ sent: 1, interrupted: true });
        expect(forgotten).toEqual(["a"]);
    });

    it("names a change somebody else overtook, and one that waited too long", async () => {
        H.updateStatus.mockRejectedValue(new Error("CONFLICT_DETECTED"));
        const old = status("contacted", "old", NOW - 4 * 24 * 60 * 60 * 1000);
        const result = await sendLeftChanges([old, status("confirmed", "taken")], NOW);
        expect(result.failed.map(({ kept: { label }, reason }) => [label, reason === "old"])).toEqual([["old", true], ["taken", false]]);
        expect(H.updateStatus).toHaveBeenCalledTimes(1);
        expect(forgotten).toEqual(["old", "taken"]);
    });

    it("makes the order with its own key and drops the form's draft of it", async () => {
        H.create.mockResolvedValue({ success: true, data: { id: "o9" } });
        const order = { idempotency_key: "k1", customer_name: "زينب", custom_created_at: null } as unknown as Extract<OutboxChange, { kind: "orderCreate" }>["order"];
        await sendLeftChanges([kept({ kind: "orderCreate", order }, "زينب")], NOW);
        expect(H.create).toHaveBeenCalledWith({ idempotency_key: "k1", customer_name: "زينب" }, "token");
        expect(H.clearDraft).toHaveBeenCalledWith({}, "k1");
        expect(H.update).not.toHaveBeenCalled();
    });

    it("sends a note under the id it was given", async () => {
        const id = crypto.randomUUID();
        await sendLeftChanges([kept({ kind: "note", table: "customer_notes", row: { id, note: "x" } }, "0770")], NOW);
        expect(H.insert).toHaveBeenCalledWith("customer_notes", id, { note: "x" });
    });
});
