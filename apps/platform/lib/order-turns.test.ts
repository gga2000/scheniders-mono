import { describe, expect, it, vi } from "vitest";
import type { Order } from "@/types/order";

const H = vi.hoisted(() => ({ version: 0 }));
vi.mock("@/lib/supabase", () => ({
    supabase: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { version: H.version }, error: null }) }) }) }) },
}));
import { inTurn } from "./order-turns";

const made = (version: number) => ({ id: "o1", version }) as Order;

describe("two changes to one order from the same version", () => {
    it("run one after the other, the second from what the first made", async () => {
        const seen: Array<number | undefined> = [];
        let finish: () => void = () => undefined;
        const first = inTurn("o1", 1, async (v) => { seen.push(v); await new Promise<void>((done) => { finish = done; }); H.version = 3; return made(2); });
        const second = inTurn("o1", 1, async (v) => { seen.push(v); return made(4); });
        await vi.waitFor(() => expect(seen).toEqual([1]));
        finish();
        await Promise.all([first, second]);
        expect(seen).toEqual([1, 3]);
    });

    it("keep the old version when somebody else changed the order in between", async () => {
        H.version = 7;
        const seen: Array<number | undefined> = [];
        await Promise.all([
            inTurn("o1", 1, async () => made(2)),
            inTurn("o1", 1, async (v) => { seen.push(v); return made(8); }),
        ]);
        expect(seen).toEqual([1]);
    });

    it("do not stop the second when the first is refused", async () => {
        const first = inTurn("o1", 1, async () => { throw new Error("no"); });
        const second = inTurn("o1", 1, async (v) => made((v ?? 0) + 1));
        await expect(first).rejects.toThrow("no");
        await expect(second).resolves.toMatchObject({ version: 2 });
    });
});
