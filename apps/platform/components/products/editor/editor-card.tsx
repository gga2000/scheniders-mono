"use client";

import { ChevronDown, CircleAlert } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

/** One white card on the sand, the same in both columns of the product page. */
export const editorCard = "rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5";

/** Where a box's own focus shows: the yellow glow alone was 1.1:1 on white, so a 2px dark edge sits inside it (WCAG 1.4.11). */
export const boxFocus =
    "focus-within:border-[var(--foreground)] focus-within:inset-ring-1 focus-within:inset-ring-[var(--foreground)] focus-within:ring-[3px] focus-within:ring-[var(--pastel-yellow)]";

/** Every value a merchant can change sits in a visible box (round 3: fields that looked like text were missed). */
export const fieldBox = `flex items-center gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] ${boxFocus} transition-[box-shadow,border-color]`;

/** A box a refused save points at: red until it holds a value. */
export const invalidBox = "border-rose-500! ring-2 ring-rose-200 focus-within:ring-rose-200 focus-within:inset-ring-rose-500! dark:ring-rose-500/30";

/** What a refused save says, right under the box it points at (a toast on top outlived the fix). */
export function FieldError({ id, message }: { id: string; message: string }) {
    const textDir = useTextDir();
    return (
        // w-fit: as wide as the sentence, so it starts where the field starts (an RTL flex row filled the width and ran from the right).
        <p id={id} role="alert" dir={textDir} className="mt-1.5 flex w-fit items-center gap-1.5 text-[13px] font-medium text-rose-700 dark:text-rose-300">
            <CircleAlert aria-hidden className="h-3.5 w-3.5 shrink-0" />
            {message}
        </p>
    );
}

/**
 * A changed, not yet saved value: a small dot after its name, in the save button's yellow (what waits
 * for «احفظ»), with an ink edge so it shows on white. Said as «تغيّر» to a screen reader.
 */
export function ChangedDot({ on }: { on?: boolean }) {
    const { t } = useLanguage();
    if (!on) return null;
    return (
        <span className="ms-2 inline-flex size-2.5 shrink-0 translate-y-[-1px] rounded-full bg-[var(--nav-accent)] inset-ring-[1.5px] inset-ring-[var(--foreground)] align-middle">
            <span className="sr-only">{t("productEditor.changedDot")}</span>
        </span>
    );
}

export const fieldLabel = "mb-1.5 block text-left text-[13px] font-medium text-foreground";

/** The card's name, a quiet hint after it, and one quiet thing at the far end (profit, the alert line). */
export function CardTitle({ title, hint, aside, required, changed }: { title: string; hint?: string; aside?: React.ReactNode; required?: boolean; changed?: boolean }) {
    const textDir = useTextDir();
    return (
        <div className="mb-3 flex min-h-6 items-center justify-between gap-3">
            <h2 dir={textDir} className="text-[16px] font-semibold text-foreground">
                {title}
                {required && <span aria-hidden className="ms-1 text-rose-500">*</span>}
                {/* The space keeps title and hint two words for a screen reader, not one. */}
                {hint && <> <span className="ms-1.5 text-[13px] font-normal text-muted">{hint}</span></>}
                <ChangedDot on={changed} />
            </h2>
            {aside}
        </div>
    );
}

/**
 * The one way the page says «عدّل» / «أضف» / «سكّر» on something that opens: bold ink words and a small
 * arrow, underlined when its row is hovered. Three looks (a grey pill, a bold word after a dot, a tile
 * corner) read as three different kinds of control.
 */
export function EditCue({ label, open = false, id }: { label: string; open?: boolean; id?: string }) {
    const textDir = useTextDir();
    return (
        <span id={id} dir={textDir} className="inline-flex shrink-0 items-center gap-1 text-[13px] font-semibold text-foreground underline-offset-4 group-hover:underline">
            {label}
            <ChevronDown aria-hidden className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")} />
        </span>
    );
}
