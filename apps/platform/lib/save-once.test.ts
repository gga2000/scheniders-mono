import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isAlreadySaved, saveOnce } from "./save-once";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** Runs a save to its end with the waits between tries skipped. */
async function run<T>(save: Promise<T>): Promise<T | Error> {
    const settled = save.catch((err: unknown) => err as Error);
    await vi.runAllTimersAsync();
    return settled;
}

const lost = () => Promise.reject(new TypeError("Failed to fetch"));

describe("saveOnce", () => {
    it("keeps one id through our own resends and the user's next press, then lets it go", async () => {
        const ids: string[] = [];
        const never = (id: string) => (ids.push(id), lost());
        expect(await run(saveOnce("a", { amount: 1 }, never))).toBeInstanceOf(TypeError);
        const lands = async (id: string) => void ids.push(id);
        await run(saveOnce("a", { amount: 1 }, lands));
        expect(new Set(ids).size).toBe(1);
        await run(saveOnce("a", { amount: 1 }, lands));
        expect(ids.at(-1)).not.toBe(ids[0]);
    });

    it("gives other content, another kind and a much later save their own ids", async () => {
        const ids: string[] = [];
        const never = (id: string) => (ids.push(id), Promise.reject(new Error("refused")));
        await run(saveOnce("b", { amount: 1 }, never));
        await run(saveOnce("b", { amount: 2 }, never));
        await run(saveOnce("c", { amount: 1 }, never));
        await vi.advanceTimersByTimeAsync(11 * 60_000);
        await run(saveOnce("b", { amount: 1 }, never));
        expect(new Set(ids).size).toBe(4);
    });

    it("keeps the id when the result only reports a refusal", async () => {
        const ids: string[] = [];
        const refuses = async (id: string) => (ids.push(id), { success: false });
        await run(saveOnce("d", {}, refuses, (r) => r.success));
        await run(saveOnce("d", {}, refuses, (r) => r.success));
        expect(new Set(ids).size).toBe(1);
    });
});

describe("isAlreadySaved", () => {
    it("knows its own earlier row from another unique rule", () => {
        expect(isAlreadySaved({ code: "23505", message: 'duplicate key value violates unique constraint "expenses_pkey"' })).toBe(true);
        expect(isAlreadySaved({ code: "23505", message: 'duplicate key value violates unique constraint "expenses_ref_key"' })).toBe(false);
        expect(isAlreadySaved(null)).toBe(false);
    });
});
