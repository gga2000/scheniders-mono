import { create } from "zustand";
import type { SearchRow } from "@/components/layout/search/search-rows";

const KEEP = 4;

interface SearchRecents {
    /** Whose rows these are (store and person): another store's are never shown. */
    owner: string | null;
    rows: SearchRow[];
    remember: (owner: string, row: SearchRow) => void;
}

/**
 * What was last opened from the top search. Kept in memory only: the rows hold
 * customers' names and phones, which must not stay on a shared computer.
 */
export const useSearchRecents = create<SearchRecents>()((set) => ({
    owner: null,
    rows: [],
    remember: (owner, row) =>
        set((s) => ({
            owner,
            rows: [row, ...(s.owner === owner ? s.rows : []).filter((r) => r.key !== row.key)].slice(0, KEEP),
        })),
}));
