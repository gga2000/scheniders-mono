import { create } from "zustand";
import type { HelperCard, HelperError, HelperRunError, HelperWork } from "@/lib/helper/protocol";

/** One line of the conversation. It lives in memory only: closing the app or signing out forgets it. */
export type HelperLine =
    | { id: string; from: "me"; text: string }
    | {
          id: string;
          from: "helper";
          text: string;
          cards: HelperCard[];
          error: HelperError | null;
          writing: boolean;
          /** What he looks up right now, until his next word. */
          doing?: HelperWork | null;
          /** Known once the answer is whole: did he look and find nothing? */
          nothing?: boolean;
      };

/** What became of a change card, so closing the panel and coming back does not offer it again. */
export type HelperCardState =
    | { step: "waiting" }
    | { step: "skipped" }
    | { step: "undone" }
    | { step: "done"; undo: string | null }
    | { step: "refused"; error: HelperRunError };

interface HelperUIState {
    isOpen: boolean;
    /** Bimo walks on the page, so his button is empty. */
    isOut: boolean;
    setOut: (isOut: boolean) => void;
    /** The person and shop the conversation belongs to: anyone else, or another shop, starts a new one. */
    owner: string | null;
    lines: HelperLine[];
    /** By the card's token, the one that changed last at the end; a card not here is still waiting. */
    cardStates: Record<string, HelperCardState>;
    setCardState: (token: string, state: HelperCardState) => void;
    open: () => void;
    close: () => void;
    /** Empties the conversation, now for this person and shop. */
    startFor: (owner: string | null) => void;
    /** Someone signed out or in: their figures leave the screen with them. */
    forget: () => void;
    add: (line: HelperLine) => void;
    /** Changes the answer being written. */
    patchAnswer: (id: string, patch: (line: Extract<HelperLine, { from: "helper" }>) => Partial<HelperLine>) => void;
}

export const useHelperStore = create<HelperUIState>()((set) => ({
    isOpen: false,
    isOut: false,
    setOut: (isOut) => set({ isOut }),
    owner: null,
    lines: [],
    cardStates: {},
    setCardState: (token, state) =>
        set((s) => ({ cardStates: Object.fromEntries([...Object.entries(s.cardStates).filter(([other]) => other !== token), [token, state]]) })),
    open: () => set({ isOpen: true }),
    close: () => set({ isOpen: false }),
    startFor: (owner) => set({ owner, lines: [], cardStates: {} }),
    forget: () => set({ isOpen: false, owner: null, lines: [], cardStates: {} }),
    add: (line) => set((s) => ({ lines: [...s.lines, line] })),
    patchAnswer: (id, patch) =>
        set((s) => ({
            lines: s.lines.map((line) => (line.id === id && line.from === "helper" ? ({ ...line, ...patch(line) } as HelperLine) : line)),
        })),
}));
