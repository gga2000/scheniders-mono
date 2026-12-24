import { create } from "zustand";
import type { HelperCard, HelperError, HelperRunError } from "@/lib/helper/protocol";

/** One line of the conversation. It lives in memory only: closing the app forgets it. */
export type HelperLine =
    | { id: string; from: "me"; text: string }
    | { id: string; from: "helper"; text: string; cards: HelperCard[]; error: HelperError | null; writing: boolean };

/** What became of a change card, so closing the panel and coming back does not offer it again. */
export type HelperCardState =
    | { step: "waiting" }
    | { step: "skipped" }
    | { step: "undone" }
    | { step: "done"; undo: string | null }
    | { step: "refused"; error: HelperRunError };

interface HelperUIState {
    isOpen: boolean;
    /** The shop the conversation is about: another shop starts a new one. */
    tenantId: string | null;
    lines: HelperLine[];
    /** By the card's token; a card not here is still waiting. */
    cardStates: Record<string, HelperCardState>;
    setCardState: (token: string, state: HelperCardState) => void;
    open: () => void;
    close: () => void;
    /** Empties the conversation, now for this shop. */
    startFor: (tenantId: string | null) => void;
    add: (line: HelperLine) => void;
    /** Changes the answer being written. */
    patchAnswer: (id: string, patch: (line: Extract<HelperLine, { from: "helper" }>) => Partial<HelperLine>) => void;
}

export const useHelperStore = create<HelperUIState>()((set) => ({
    isOpen: false,
    tenantId: null,
    lines: [],
    cardStates: {},
    setCardState: (token, state) => set((s) => ({ cardStates: { ...s.cardStates, [token]: state } })),
    open: () => set({ isOpen: true }),
    close: () => set({ isOpen: false }),
    startFor: (tenantId) => set({ tenantId, lines: [], cardStates: {} }),
    add: (line) => set((s) => ({ lines: [...s.lines, line] })),
    patchAnswer: (id, patch) =>
        set((s) => ({
            lines: s.lines.map((line) => (line.id === id && line.from === "helper" ? ({ ...line, ...patch(line) } as HelperLine) : line)),
        })),
}));
