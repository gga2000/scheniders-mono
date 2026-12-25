import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queriesOn, recordingSupabase, resetRecording, respond, type RecordedQuery } from "@/lib/__fixtures__/recording-supabase";

/*
 * The one job that deletes orders for good. It takes an order only when it is
 * in the trash and has been there for 30 days.
 */

vi.mock("@/lib/supabase-server", () => ({ createSupabaseServiceClient: () => recordingSupabase }));
vi.mock("@/lib/env", () => ({ env: { CRON_SECRET: "test-cron-secret" } }));
vi.mock("@sentry/nextjs", () => ({ captureCheckIn: vi.fn(), captureException: vi.fn(), captureMessage: vi.fn(), flush: vi.fn(async () => true) }));

import { GET } from "./route";

type Row = { id: string; order_id: string; tenant_id: string; created_at: string; deleted_at: string | null };
const day = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
const row = (id: string, deleted_at: string | null): Row => ({ id, order_id: `n-${id}`, tenant_id: "t1", created_at: day(400), deleted_at });
let orders: Row[] = [];
/** Runs between the job's read and its delete. */
let between = () => {};

/** Answers a query the way the database would: only the rows its own filters let through. */
function matching(q: RecordedQuery): Row[] {
    return orders.filter((o) => q.ops.every(({ op, args }) => {
        const value = o[args[0] as keyof Row];
        if (op === "not") return value !== null;
        if (op === "lt") return value !== null && value < String(args[1]);
        if (op === "in") return (args[1] as string[]).includes(o.id);
        return true;
    }));
}

const run = () => GET(new Request("http://x/api/cron/cleanup-deleted-orders", { headers: { authorization: "Bearer test-cron-secret" } }));

beforeEach(() => {
    resetRecording();
    between = () => {};
    orders = [row("live", null), row("trashed-3-days", day(3)), row("trashed-29-days", day(29)), row("trashed-31-days", day(31))];
    respond((q) => {
        if (q.target !== "orders") return { data: null, error: null };
        const rows = matching(q);
        if (q.ops.some((o) => o.op === "delete")) orders = orders.filter((o) => !rows.includes(o));
        else between();
        return { data: rows, error: null };
    });
});
afterEach(() => vi.restoreAllMocks());

describe("cleanup-deleted-orders", () => {
    it("deletes only what has been in the trash for 30 days, and writes it down", async () => {
        const res = await run();
        expect(await res.json()).toMatchObject({ success: true, deletedCount: 1 });
        expect(orders.map((o) => o.id)).toEqual(["live", "trashed-3-days", "trashed-29-days"]);
        const [log] = queriesOn("order_deletion_log");
        expect(log.ops[0].args[0]).toEqual([expect.objectContaining({ tenant_id: "t1", order_count: 1, order_ids: ["trashed-31-days"] })]);
    });

    it("names at most 200 orders in one delete, and writes down what went before a failure", async () => {
        orders = Array.from({ length: 450 }, (_, i) => row(`o${i}`, day(40)));
        let deletes = 0;
        respond((q) => {
            if (q.target !== "orders") return { data: null, error: null };
            const rows = matching(q);
            if (!q.ops.some((o) => o.op === "delete")) return { data: rows, error: null };
            deletes += 1;
            expect(rows.length).toBeLessThanOrEqual(200);
            return deletes === 3 ? { data: null, error: { message: "timeout" } } : { data: rows, error: null };
        });
        vi.spyOn(console, "error").mockImplementation(() => {});
        expect((await run()).status).toBe(500);
        expect(queriesOn("order_deletion_log")[0].ops[0].args[0]).toEqual([expect.objectContaining({ order_count: 400 })]);
    });

    it("leaves an order that was taken out of the trash while it ran", async () => {
        between = () => { orders = orders.map((o) => (o.id === "trashed-31-days" ? { ...o, deleted_at: null } : o)); };
        await run();
        expect(orders.map((o) => o.id)).toContain("trashed-31-days");
    });
});
