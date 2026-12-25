import type { EditorString } from "@/lib/editor-i18n";

/** What one section calls a field, and what to know before filling it in. */
export interface SectionFieldWords {
    label?: EditorString;
    help?: EditorString;
}

/** Editor labels for the fields and options of the looks' own sections. */
export interface LookLabels {
    /** Keyed by the schema key without its `_i18n` suffix. */
    fields: Record<string, EditorString>;
    /** Keyed by the enum value. */
    options: Record<string, EditorString>;
    /** A section's own words for its fields, by section type, then by field
     *  (the boxes of a list's items are the section's fields too). */
    sections?: Record<string, Record<string, SectionFieldWords>>;
}
