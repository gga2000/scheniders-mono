import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Answer = { data: unknown; error: unknown };
const H = vi.hoisted(() => ({ inserts: [] as unknown[], answers: [] as Answer[], landed: { data: null, error: null } as Answer }));
vi.mock("@/lib/supabase", () => ({
    supabase: {
        from: () => ({
            insert: (row: unknown) => ({ select: () => ({ single: async () => { H.inserts.push(row); return H.answers.shift(); } }) }),
            select: () => ({ eq: () => ({ maybeSingle: async () => H.landed }) }),
        }),
    },
}));
import { insertOnce } from "./insert-once";

const NO_ANSWER: Answer = { data: null, error: { message: "TypeError: Failed to fetch" } };
async function finish<T>(work: Promise<T>) {
    const settled = Promise.allSettled([work]);
    await vi.runAllTimersAsync();
    return (await settled)[0];
}
beforeEach(() => { vi.useFakeTimers(); H.inserts = []; H.landed = { data: null, error: null }; });
afterEach(() => vi.useRealTimers());

describe("insertOnce", () => {
    it("sends the same id again, and takes the landed row even when another rule refuses first", async () => {
        H.answers = [NO_ANSWER, { data: null, error: { code: "P0001", message: "product cap reached" } }];
        H.landed = { data: { id: "x", name: "عطر" }, error: null };
        expect(await finish(insertOnce("products", { name: "عطر" }))).toMatchObject({ status: "fulfilled", value: { name: "عطر" } });
        const [first, second] = H.inserts as Array<{ id: string }>;
        expect(second.id).toBe(first.id);
    });

    it("throws a real refusal, and makes a new row for the same words typed again after a save", async () => {
        const refusal = { code: "42501", message: "not allowed" };
        H.answers = [{ data: null, error: refusal }];
        expect(await finish(insertOnce("customer_notes", { note: "a" }))).toMatchObject({ status: "rejected", reason: refusal });
        H.answers = [{ data: { id: "1" }, error: null }, { data: { id: "2" }, error: null }];
        H.inserts = [];
        await finish(insertOnce("customer_notes", { note: "b" }));
        await finish(insertOnce("customer_notes", { note: "b" }));
        const [one, two] = H.inserts as Array<{ id: string }>;
        expect(two.id).not.toBe(one.id);
    });
});
