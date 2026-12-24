import { beforeEach, describe, expect, it, vi } from "vitest";
import { queriesOn, resetRecording, respond } from "@/lib/__fixtures__/recording-supabase";

vi.mock("@/lib/supabase", async () =>
    (await import("@/lib/__fixtures__/recording-supabase")).recordingSupabaseModule());
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({}) }));

import { fetchFollowedShipments } from "./use-prime-shipments";

beforeEach(resetRecording);

// Order path audit E8 and E13: a parcel 60 days old left every screen while its
// order was still in transit, and reads stopped at 1,000 rows without an error.
describe("fetchFollowedShipments", () => {
    it("reads open orders' parcels whatever their age, and cancelled ones inside the window", async () => {
        await fetchFollowedShipments("t1", "id, orders!inner(status)", { withTrashed: false });
        const [out, cancelled] = queriesOn("prime_shipments");
        expect(out.ops).toContainEqual({ op: "in", args: ["orders.status", ["confirmed", "in_transit"]] });
        expect(out.ops.some((o) => o.op === "gte")).toBe(false);
        expect(cancelled.ops).toContainEqual({ op: "eq", args: ["orders.status", "cancelled"] });
        expect(cancelled.ops).toContainEqual({ op: "gte", args: ["sent_at", expect.any(String)] });
        for (const query of [out, cancelled]) {
            expect(query.ops).toContainEqual({ op: "eq", args: ["tenant_id", "t1"] });
            expect(query.ops).toContainEqual({ op: "is", args: ["orders.deleted_at", null] });
        }
    });

    it("reads past the 1,000 rows one answer holds", async () => {
        respond((query) => {
            const from = Number(query.ops.find((o) => o.op === "range")?.args[0]);
            const open = query.ops.some((o) => o.op === "in");
            return { data: open ? Array.from({ length: from === 0 ? 1000 : 5 }, (_, i) => ({ id: from + i })) : [], error: null };
        });
        expect(await fetchFollowedShipments("t1", "id, orders!inner(status)", { withTrashed: true })).toHaveLength(1005);
    });
});
