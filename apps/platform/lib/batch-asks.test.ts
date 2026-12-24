import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBatchedAsk } from "./batch-asks";

const load = vi.fn(async (keys: string[], scope: string) => new Map(keys.map((k) => [k, `${scope}:${k}`])));

beforeEach(() => {
    vi.useFakeTimers();
    load.mockClear();
});
afterEach(() => vi.useRealTimers());

describe("createBatchedAsk", () => {
    it("sends a screen of cards as one quick request", async () => {
        const ask = createBatchedAsk({ max: 60, load, missing: "" });
        const answers = Promise.all([ask("a", "shop"), ask("b", "shop"), ask("a", "shop")]);
        await vi.advanceTimersByTimeAsync(30);
        expect(load.mock.calls).toEqual([[["a", "b"], "shop"]]);
        expect(await answers).toEqual(["shop:a", "shop:b", "shop:a"]);
    });

    it("gathers the cards that pass while scrolling", async () => {
        const ask = createBatchedAsk({ max: 60, load, missing: "" });
        const answers: Promise<string>[] = [];
        for (let i = 0; i < 20; i++) {
            answers.push(ask(`card${i}`, "shop"));
            await vi.advanceTimersByTimeAsync(60);
        }
        await vi.advanceTimersByTimeAsync(400);
        // 1.2 s of scrolling: the first ask, then one request every 0.4 s.
        expect(load.mock.calls.length).toBeLessThanOrEqual(4);
        expect(await Promise.all(answers)).toEqual(Array.from({ length: 20 }, (_, i) => `shop:card${i}`));
    });

    it("splits past the limit and never mixes two shops", async () => {
        const ask = createBatchedAsk({ max: 2, load, missing: "" });
        const answers = Promise.all([ask("a", "one"), ask("b", "one"), ask("c", "one"), ask("a", "two")]);
        await vi.advanceTimersByTimeAsync(400);
        expect(load.mock.calls).toEqual([[["a", "b"], "one"], [["c"], "one"], [["a"], "two"]]);
        expect(await answers).toEqual(["one:a", "one:b", "one:c", "two:a"]);
    });

    it("gives the missing value for a key the answer leaves out, and passes a failure on", async () => {
        const ask = createBatchedAsk<string>({ max: 60, load: async () => new Map(), missing: "none" });
        const answer = ask("a", "shop");
        await vi.advanceTimersByTimeAsync(30);
        expect(await answer).toBe("none");

        const failing = createBatchedAsk<string>({ max: 60, load: () => Promise.reject(new Error("down")), missing: "" });
        const failed = expect(failing("a", "shop")).rejects.toThrow("down");
        await vi.advanceTimersByTimeAsync(30);
        await failed;
    });
});
