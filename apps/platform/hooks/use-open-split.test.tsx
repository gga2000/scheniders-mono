import { beforeEach, describe, expect, it, vi } from "vitest";
import { queriesOn, resetRecording, respond } from "@/lib/__fixtures__/recording-supabase";

vi.mock("@/lib/supabase", async () =>
    (await import("@/lib/__fixtures__/recording-supabase")).recordingSupabaseModule());
vi.mock("@/app/actions/orders", () => ({ unsplitOrderAction: vi.fn() }));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: vi.fn() }));
vi.mock("@/hooks/use-toast", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import { fetchOpenSplit } from "./use-open-split";

const child = { status: "rejected", deleted_at: null, waseet_qr_id: null, refund_status: "none" };
const answer = (row: unknown, moves: unknown[] = []) => respond((q) => ({
    data: q.target === "order_split_log" ? { id: "log1", return_order_id: "r1" } : q.target === "inventory_ledger" ? moves : row,
    error: null,
}));

beforeEach(resetRecording);

describe("fetchOpenSplit", () => {
    it("offers the undo while the return order is untouched, however old the split is", async () => {
        answer(child);
        expect(await fetchOpenSplit("t1", "o1")).toBe("log1");
    });

    it.each([
        ["moved on", { ...child, status: "completed" }],
        ["was trashed", { ...child, deleted_at: "2026-12-14T17:35:00Z" }],
        ["was sent", { ...child, waseet_qr_id: "5" }],
        ["has a refund", { ...child, refund_status: "refunded" }],
        ["is gone", null],
    ])("does not when the return order %s", async (_name, row) => {
        answer(row);
        expect(await fetchOpenSplit("t1", "o1")).toBeNull();
    });

    it("does not once the desk took the returned half in as damaged, until that is undone", async () => {
        const damaged = { reason: "return:write_off", delta_stock: -1, delta_open_box: 0 };
        answer(child, [damaged]);
        expect(await fetchOpenSplit("t1", "o1")).toBeNull();
        answer(child, [{ reason: "undo_return:write_off", delta_stock: 1, delta_open_box: 0 }, damaged]);
        expect(await fetchOpenSplit("t1", "o1")).toBe("log1");
        // Back on the shelf as new moves nothing the split had not moved already.
        answer(child, [{ reason: "return:restock", delta_stock: 0, delta_open_box: 0 }]);
        expect(await fetchOpenSplit("t1", "o1")).toBe("log1");
    });

    it("does not look for a return order when nothing was split", async () => {
        respond(() => ({ data: null, error: null }));
        expect(await fetchOpenSplit("t1", "o1")).toBeNull();
        expect(queriesOn("orders")).toEqual([]);
    });
});
