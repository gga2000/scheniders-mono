"use client";

import { useState } from "react";
import { StickyNote } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { OW_CHIP_BTN, OW_FIELD } from "./ui";

/** Longest note a line keeps: it has to fit under the product on the card list and the label. */
export const LINE_NOTE_MAX = 80;

/** The shop's note on one line, as the packer reads it (idea 19). */
export function LineNoteText({ note, className }: { note?: string; className?: string }) {
    const dir = useTextDir();
    if (!note?.trim()) return null;
    return (
        <p className={cn("mt-0.5 flex min-w-0 items-center gap-1 text-[12px] font-semibold text-amber-800 dark:text-amber-300", className)} data-testid="line-note">
            <StickyNote className="h-3 w-3 shrink-0" aria-hidden="true" />
            <bdi dir={dir} className="truncate">{note.trim()}</bdi>
        </p>
    );
}

/**
 * While editing: a small «ملاحظة» button that opens one line to type in. A
 * line that already has a note shows the box straight away.
 */
export function LineNoteButton({ onOpen }: { onOpen: () => void }) {
    const { t } = useLanguage();
    return (
        <button type="button" onClick={onOpen} className={cn(OW_CHIP_BTN, "h-[22px] gap-1 rounded-[7px] px-2 text-[11.5px] max-md:h-9 max-md:rounded-[12px] max-md:px-3 max-md:text-[14px]")} data-testid="line-note-add">
            <StickyNote className="h-3 w-3" aria-hidden="true" />
            {t("manyItems.note.add")}
        </button>
    );
}

export function LineNoteField({ note, onChange }: { note: string; onChange: (note: string) => void }) {
    const { t } = useLanguage();
    return (
        <input
            type="text"
            dir="auto"
            value={note}
            maxLength={LINE_NOTE_MAX}
            autoFocus={note === ""}
            onChange={(e) => onChange(e.target.value)}
            placeholder={t("manyItems.note.placeholder")}
            aria-label={t("manyItems.note.label")}
            className={cn(OW_FIELD, "mt-1.5 h-8 w-full rounded-lg px-2.5 text-[12.5px] max-md:h-12 max-md:rounded-[14px] max-md:px-3.5 max-md:text-[16px]")}
            data-testid="line-note-field"
        />
    );
}

/** Which lines have their note box open while editing (a note already there counts as open). */
export function useOpenNotes() {
    const [open, setOpen] = useState<ReadonlySet<number>>(new Set());
    return {
        isOpen: (index: number, note?: string) => note !== undefined || open.has(index),
        openAt: (index: number) => setOpen((prev) => new Set(prev).add(index)),
        reset: () => setOpen(new Set()),
    };
}
