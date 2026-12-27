"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Each part of the order window has its own quiet colour, shown on a small tile
 * beside its title. The colour says which part you are in; the text stays ink.
 */
export const SECTION_TONE = {
    products: "bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300",
    customer: "bg-sky-100 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300",
    // Not text-amber-700: globals.css turns any dark span with bg-amber-100 + text-amber-700 red.
    address: "bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300",
    delivery: "bg-teal-100 text-teal-700 dark:bg-teal-400/15 dark:text-teal-300",
    source: "bg-violet-100 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300",
    discount: "bg-rose-100 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300",
    payment: "bg-green-100 text-green-700 dark:bg-green-400/15 dark:text-green-300",
} as const;

export type SectionTone = keyof typeof SECTION_TONE;

/**
 * The same colours, very soft, on the fields of a part while editing: set on
 * the part, read by OW_FIELD (background, line, focus ring). Light enough
 * that the typed text stays the loudest thing in the field.
 */
export const FIELD_TONE = {
    customer: "[--ow-field-bg:#F5FAFE] [--ow-field-line:#CBE2F2] [--ow-field-ring:#BAE0F7] dark:[--ow-field-bg:rgba(56,189,248,0.05)] dark:[--ow-field-line:rgba(56,189,248,0.24)] dark:[--ow-field-ring:rgba(56,189,248,0.35)]",
    address: "[--ow-field-bg:#FFFAF1] [--ow-field-line:#EED9B2] [--ow-field-ring:#F8DD9A] dark:[--ow-field-bg:rgba(251,191,36,0.05)] dark:[--ow-field-line:rgba(251,191,36,0.24)] dark:[--ow-field-ring:rgba(251,191,36,0.35)]",
    delivery: "[--ow-field-bg:#F3FBF9] [--ow-field-line:#C2E2DA] [--ow-field-ring:#A7EBDD] dark:[--ow-field-bg:rgba(45,212,191,0.05)] dark:[--ow-field-line:rgba(45,212,191,0.24)] dark:[--ow-field-ring:rgba(45,212,191,0.35)]",
    discount: "[--ow-field-bg:#FFF6F7] [--ow-field-line:#F1CDD3] [--ow-field-ring:#FBC5CF] dark:[--ow-field-bg:rgba(251,113,133,0.05)] dark:[--ow-field-line:rgba(251,113,133,0.24)] dark:[--ow-field-ring:rgba(251,113,133,0.35)]",
} as const satisfies Partial<Record<SectionTone, string>>;

/** The title of a part of the window: a tinted icon tile and the words. */
export function SectionTitle({ tone, icon, children, className }: { tone: SectionTone; icon: ReactNode; children: ReactNode; className?: string }) {
    return (
        <span className={cn("flex min-h-6 items-center gap-2 text-[12.5px] font-bold text-foreground/85 max-md:min-h-9 max-md:text-[16px]", className)}>
            <span aria-hidden="true" className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-[8px] [&>svg]:h-3.5 [&>svg]:w-3.5 max-md:h-8 max-md:w-8 max-md:rounded-[10px] max-md:[&>svg]:h-[18px] max-md:[&>svg]:w-[18px]", SECTION_TONE[tone])}>
                {icon}
            </span>
            {children}
        </span>
    );
}

/**
 * Double-click on a value to edit it: the window switches to editing and the
 * cursor lands in that field (marked with data-edit-field in the edit view).
 */
export function editAt(startEditing: () => void, field?: string) {
    startEditing();
    if (!field) return;
    // Two frames: one for the edit view to mount, one for its inputs to take their values.
    requestAnimationFrame(() => requestAnimationFrame(() => {
        const input = document.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[data-order-window] [data-edit-field="${field}"]`);
        if (!input) return;
        input.focus();
        const end = input.value.length;
        input.setSelectionRange?.(end, end);
    }));
}

/** The look of a value that opens its own editor on double-click. */
export const QUICK_EDIT = "cursor-text rounded-xl transition-colors hover:bg-[var(--ow-tint)]";
