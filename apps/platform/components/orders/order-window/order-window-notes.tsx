"use client";

import { showReorderNote } from "@/lib/order-format-utils";
import { cn } from "@/lib/utils";
import { VoiceMicButton } from "@/components/voice/voice-mic-button";
import type { OrderDetailsView } from "../order-details/use-order-details-model";
import { editAt } from "./order-window-section";

type NotesKey = "notes" | "internal_notes";

const TONES = {
    notes: {
        panel: "border-amber-200 bg-amber-50 dark:border-amber-400/20 dark:bg-amber-400/10",
        title: "text-amber-900 dark:text-amber-200",
        field: "border-amber-300 focus:ring-amber-200 dark:border-amber-400/40",
    },
    internal_notes: {
        panel: "border-blue-200 bg-blue-50 dark:border-blue-400/20 dark:bg-blue-400/10",
        title: "text-blue-900 dark:text-blue-200",
        field: "border-blue-300 focus:ring-blue-200 dark:border-blue-400/40",
    },
} as const;

/**
 * The two notes of an order, side by side: the one printed on the invoice
 * (amber) and the one only staff see (blue). The colours are the labels.
 */
export function OrderWindowNotes({ m }: { m: OrderDetailsView }) {
    const { order, isEditing, formData, updateFormData, handleEdit, t } = m;

    const valueOf = (key: NotesKey): string => (isEditing && formData[key] !== undefined ? formData[key] ?? "" : order[key] ?? "");

    const note = (key: NotesKey, titleKey: string, hintKey: string, placeholderKey: string, emptyKey: string) => {
        const tone = TONES[key];
        const value = valueOf(key);
        return (
            <div
                className={cn("flex min-h-[84px] flex-col gap-1.5 rounded-2xl border px-3.5 py-2.5", tone.panel, !isEditing && "cursor-text")}
                onDoubleClick={isEditing ? undefined : () => editAt(handleEdit, key)}
                title={isEditing ? undefined : t("orderWindow.quickEdit")}
            >
                <span className={cn("flex items-baseline gap-1.5", tone.title)}>
                    <span className="text-[12.5px] font-bold max-md:text-[16px]">{t(titleKey)}</span>
                    <span className="text-[11.5px] font-medium max-md:text-[14px]">{t(hintKey)}</span>
                </span>
                {isEditing ? (
                    <div className="relative flex-1">
                        <textarea
                            value={value}
                            onChange={(e) => updateFormData(key, e.target.value)}
                            data-edit-field={key}
                            placeholder={t(placeholderKey)}
                            aria-label={t(titleKey)}
                            className={cn("h-full min-h-[44px] w-full resize-none rounded-[10px] border bg-[var(--card-bg)] py-2 ps-3 pe-10 text-[13.5px] font-medium text-foreground focus:outline-none focus:ring-2 max-md:min-h-[88px] max-md:rounded-[16px] max-md:ps-4 max-md:pe-14 max-md:text-[16px]", tone.field)}
                        />
                        <VoiceMicButton value={value} onValueChange={(next) => updateFormData(key, next)} className="end-1.5 top-1.5" />
                    </div>
                ) : value ? (
                    // dir="auto": a note takes the direction of its own first letter.
                    <p dir="auto" className="whitespace-pre-wrap text-left text-[13.5px] font-medium text-foreground">
                        {/* The stored reorder marker stays English for the courier import; it reads in the page's language here. */}
                        {key === "notes" ? showReorderNote(value, (orderId) => t("orders.note.reorderFrom", { orderId })) : value}
                    </p>
                ) : (
                    <p className="text-[13px] text-muted">{t(emptyKey)}</p>
                )}
            </div>
        );
    };

    return (
        <div className={cn("grid shrink-0 grid-cols-2 gap-3 max-md:grid-cols-1", isEditing && "min-h-[84px] flex-1")}>
            {note("notes", "orderDetail.orderNotes", "orderDetail.invoiceNote", "orderDetail.orderNotesPlaceholder", "orderDetail.noNotes")}
            {note("internal_notes", "orderDetail.internalNotes", "orderDetail.employeesOnly", "orderDetail.internalNotesPlaceholder", "orderDetail.noInternalNotes")}
        </div>
    );
}
