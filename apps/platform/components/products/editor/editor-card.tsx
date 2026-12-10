"use client";

import { useTextDir } from "@/hooks/use-language";

/** One white card on the sand, the same in both columns of the product page. */
export const editorCard = "rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-5";

/** Every value a merchant can change sits in a visible box (round 3: fields that looked like text were missed). */
export const fieldBox =
    "flex items-center gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] focus-within:ring-2 focus-within:ring-[var(--pastel-yellow)] transition-shadow";

/** A box a refused save points at: red until it holds a value. */
export const invalidBox = "border-rose-400 ring-2 ring-rose-200 focus-within:ring-rose-200 dark:ring-rose-500/30";

export const fieldLabel = "mb-1.5 block text-left text-[13px] font-medium text-foreground";

/** The card's name, a quiet hint after it, and one quiet thing at the far end (profit, the alert line). */
export function CardTitle({ title, hint, aside, required }: { title: string; hint?: string; aside?: React.ReactNode; required?: boolean }) {
    const textDir = useTextDir();
    return (
        <div className="mb-3 flex min-h-6 items-center justify-between gap-3">
            <h2 dir={textDir} className="text-[16px] font-semibold text-foreground">
                {title}
                {required && <span aria-hidden className="ms-1 text-rose-500">*</span>}
                {hint && <span className="ms-2 text-[13px] font-normal text-muted">{hint}</span>}
            </h2>
            {aside}
        </div>
    );
}
