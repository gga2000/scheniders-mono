import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({}) }));
vi.mock("@/lib/authed-fetch", () => ({ authedFetch: vi.fn(), readApiJson: vi.fn() }));

import { helperAskSchema, HISTORY_MAX, HISTORY_TEXT_MAX } from "@/lib/helper/protocol";
import { useHelperStore, type HelperLine } from "@/store/use-helper-store";
import { historyOf } from "./use-helper";

const answer = (text: string, over: Partial<Extract<HelperLine, { from: "helper" }>> = {}): HelperLine => ({ id: text, from: "helper", text, cards: [], error: null, writing: false, ...over });

describe("what goes along with the next question", () => {
    it("is always something the server takes: long answers cut, failed ones left out", () => {
        const lines: HelperLine[] = [answer("", { error: "failed" }), ...Array.from({ length: 12 }, (_, i) => answer(`${i} ${"ك".repeat(HISTORY_TEXT_MAX + 500)}`))];
        const history = historyOf(lines, {});
        expect(history).toHaveLength(HISTORY_MAX);
        expect(helperAskSchema.safeParse({ question: "؟", history }).success).toBe(true);
    });

    it("tells what became of a card, even when the answer was only a card", () => {
        const change = { kind: "expense", date: "2026-12-24", category: "shipping", amount: 25_000, description: "توصيل" } as const;
        const line = answer("", { cards: [{ kind: "change", change, token: "t", expiresAt: 0 }] });
        expect(historyOf([line], { t: { step: "done", undo: null } })).toEqual([{ from: "helper", text: "…", note: 'Card (expense 25000 shipping "توصيل"): tapped, the change is made.' }]);
    });
});

describe("a shared computer", () => {
    beforeEach(() => useHelperStore.setState({ isOpen: true, owner: "u1:a", lines: [answer("مبيعاتك 9,840,000")], cardStates: { t: { step: "waiting" } } }));

    it("forgets the conversation with the person", () => {
        useHelperStore.getState().forget();
        expect(useHelperStore.getState()).toMatchObject({ isOpen: false, owner: null, lines: [], cardStates: {} });
    });
});
