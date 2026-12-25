import type { EditorString } from "@/lib/editor-i18n";

/** Editor labels for the fields and options of the looks' own sections. */
export interface LookLabels {
    /** Keyed by the schema key without its `_i18n` suffix. */
    fields: Record<string, EditorString>;
    /** Keyed by the enum value. */
    options: Record<string, EditorString>;
}
