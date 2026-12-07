"use client";

import { useLanguage } from "@/hooks/use-language";
import { NoteCardsTab } from "./note-cards-tab";
import type { NoteCardFormData } from "./note-cards-tab";
import { EditorChapter } from "./editor-chapter";

interface ProductCMSTabsProps {
    noteCards: NoteCardFormData[];
    onNoteCardsChange: (noteCards: NoteCardFormData[]) => void;
    /** Needed for note-card image uploads; undefined in create mode. */
    productId?: string;
}

/** The note cards under the product on the store page, as one chapter with its count. */
export function ProductCMSTabs({
    noteCards,
    onNoteCardsChange,
    productId,
}: ProductCMSTabsProps) {
    const { t } = useLanguage();
    return (
        <EditorChapter id="section-notes" title={t("products.ed.noteCards")} count={noteCards.length}>
            <NoteCardsTab
                noteCards={noteCards}
                onChange={onNoteCardsChange}
                productId={productId}
            />
        </EditorChapter>
    );
}
