import { create } from "zustand";
import type { SheetEdits } from "@/lib/products/sheet-model";

interface ProductSheetStore {
    /** The shop the changes belong to; another shop's never show. */
    tenantId: string | null;
    edits: SheetEdits;
    setEdits: (tenantId: string | null, edits: SheetEdits) => void;
    /** A save is on its way: the cells wait for it. */
    saving: boolean;
    setSaving: (saving: boolean) => void;
}

/**
 * What was typed in «جدول تعديل» and not saved yet. Kept here, not in the
 * table, so a search that hides every row, another view or a look at a
 * product's page does not throw the changes away.
 */
export const useProductSheetStore = create<ProductSheetStore>()((set) => ({
    tenantId: null,
    edits: {},
    setEdits: (tenantId, edits) => set({ tenantId, edits }),
    saving: false,
    setSaving: (saving) => set({ saving }),
}));
