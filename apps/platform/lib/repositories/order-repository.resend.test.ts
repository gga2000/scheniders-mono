import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

/*
 * A save whose answer never came may still have landed. It is sent again, and
 * the version guard then refuses our own write as a conflict: reading the row
 * back must tell that apart from somebody else's edit.
 */

type Answer = { data: unknown; error: unknown };
const H = vi.hoisted(() => ({ writes: [] as Answer[], read: { data: null, error: null } as Answer, sent: 0 }));

vi.mock("@/lib/supabase", () => {
    const answering = (answer: () => Answer) => {
        const chain: Record<string, unknown> = {};
        for (const op of ["eq", "select"]) chain[op] = () => chain;
        chain.maybeSingle = async () => answer();
        return chain;
    };
    return {
        supabase: {
            from: () => ({
                update: () => answering(() => {
                    const answer = H.writes[H.sent];
                    H.sent += 1;
                    return answer;
                }),
                select: () => answering(() => H.read),
            }),
        },
    };
});

import { orderRepository } from "./order-repository";

const NO_ANSWER: Answer = { data: null, error: { message: "TypeError: Failed to fetch" } };
const REFUSED_BY_VERSION: Answer = { data: null, error: null };
const row = (over: Record<string, unknown> = {}) => ({ id: "o1", status: "confirmed", phone: "0770", version: 2, items: [], ...over });

/** Runs `save` through every wait between tries. */
async function finish<T>(save: Promise<T>): Promise<PromiseSettledResult<T>> {
    const settled = Promise.allSettled([save]);
    await vi.runAllTimersAsync();
    return (await settled)[0];
}

beforeEach(() => {
    vi.useFakeTimers();
    H.writes = [];
    H.read = { data: null, error: null };
    H.sent = 0;
});
afterEach(() => vi.useRealTimers());

describe("an order save on a weak line", () => {
    it("is sent again until it is answered", async () => {
        H.writes = [NO_ANSWER, NO_ANSWER, { data: row({ phone: "0771" }), error: null }];
        const result = await finish(orderRepository.update("o1", { phone: "0771" }, 1));
        expect(result).toMatchObject({ status: "fulfilled", value: { phone: "0771" } });
        expect(H.sent).toBe(3);
    });

    it("takes a conflict with our own landed write as saved", async () => {
        H.writes = [NO_ANSWER, REFUSED_BY_VERSION];
        H.read = { data: row({ phone: "0771" }), error: null };
        const result = await finish(orderRepository.update("o1", { phone: "0771" }, 1));
        expect(result).toMatchObject({ status: "fulfilled", value: { phone: "0771", version: 2 } });
    });

    it("knows its own write when the browser itself had resent it", async () => {
        H.writes = [REFUSED_BY_VERSION];
        H.read = { data: row({ phone: "0771" }), error: null };
        const result = await finish(orderRepository.update("o1", { phone: "0771" }, 1));
        expect(result).toMatchObject({ status: "fulfilled", value: { phone: "0771", version: 2 } });
    });

    it("still reports somebody else's edit", async () => {
        H.writes = [NO_ANSWER, REFUSED_BY_VERSION];
        H.read = { data: row({ phone: "0799" }), error: null };
        const result = await finish(orderRepository.update("o1", { phone: "0771" }, 1));
        expect(result).toMatchObject({ status: "rejected", reason: { message: "CONFLICT_DETECTED" } });
    });

    it("does not send a refused save again", async () => {
        H.writes = [{ data: null, error: { message: "permission denied", code: "42501" } }];
        const result = await finish(orderRepository.update("o1", { phone: "0771" }, 1));
        expect(result.status).toBe("rejected");
        expect(H.sent).toBe(1);
    });
});

describe("a status change on a weak line", () => {
    it("knows the write a closed page had landed, and not the same change by somebody else", async () => {
        H.writes = [REFUSED_BY_VERSION, REFUSED_BY_VERSION];
        H.read = { data: row({ status: "contacted", last_status_changed_by_name: "Noor" }), error: null };
        expect(await finish(orderRepository.updateStatus("o1", "contacted", undefined, "Noor", undefined, 1)))
            .toMatchObject({ status: "fulfilled", value: { status: "contacted" } });
        expect(await finish(orderRepository.updateStatus("o1", "contacted", undefined, "Karrar", undefined, 1)))
            .toMatchObject({ status: "rejected", reason: { message: "CONFLICT_DETECTED" } });
    });

    it("outlasts a cut of several tries", async () => {
        H.writes = [NO_ANSWER, NO_ANSWER, NO_ANSWER, { data: row({ status: "contacted" }), error: null }];
        const result = await finish(orderRepository.updateStatus("o1", "contacted", undefined, undefined, undefined, 1));
        expect(result).toMatchObject({ status: "fulfilled", value: { status: "contacted" } });
        expect(H.sent).toBe(4);
    });

    it("gives up after its last try", async () => {
        H.writes = Array.from({ length: 10 }, () => NO_ANSWER);
        const result = await finish(orderRepository.updateStatus("o1", "contacted", undefined, undefined, undefined, 1));
        expect(result.status).toBe("rejected");
        expect(H.sent).toBe(5);
    });
});
