import { describe, expect, it } from "vitest";
import type { HelperCard } from "@/lib/helper/protocol";
import type { HelperLine } from "@/store/use-helper-store";
import { moodOf } from "./mood";

const card: HelperCard = {
    kind: "change",
    token: "t",
    expiresAt: 0,
    change: { kind: "stock", productId: "11111111-1111-4111-8111-111111111111", variantId: null, name: "Fusion", from: 3, to: 23, held: 0, reason: "received" },
};
const answer = (over: Partial<Extract<HelperLine, { from: "helper" }>> = {}): HelperLine => ({
    id: "a", from: "helper", text: "", cards: [card], error: null, writing: false, ...over,
});

describe("Bimo's mood", () => {
    it("greets an empty panel and listens while someone types", () => {
        expect(moodOf(undefined, {}, false)).toBe("hi");
        expect(moodOf(undefined, {}, true)).toBe("listen");
    });

    it("thinks from the question until the answer is written, even if the next one is being typed", () => {
        expect(moodOf({ id: "q", from: "me", text: "؟" }, {}, false)).toBe("think");
        expect(moodOf(answer({ writing: true }), {}, true)).toBe("think");
    });

    it("is sorry when the answer or the change failed", () => {
        expect(moodOf(answer({ error: "failed" }), {}, false)).toBe("sorry");
        expect(moodOf(answer(), { t: { step: "refused", error: "failed" } }, false)).toBe("sorry");
    });

    it("celebrates only a change that was made, not one waiting, skipped or taken back", () => {
        expect(moodOf(answer(), { t: { step: "done", undo: null } }, false)).toBe("done");
        for (const step of ["waiting", "skipped", "undone"] as const) expect(moodOf(answer(), { t: { step } }, false)).toBe("hi");
        expect(moodOf(answer(), {}, false)).toBe("hi");
    });
});
