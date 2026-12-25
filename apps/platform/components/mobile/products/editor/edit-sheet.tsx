"use client";

import type { ReactNode } from "react";
import { PhoneSheet } from "@/components/mobile/shell/phone-sheet";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

/**
 * The computer page's own fields inside a phone sheet. They are written left to
 * right with their lines set by hand, so here a line follows the page's side,
 * and a switch, which only slides left to right, keeps its own. The small print
 * grows to a phone's sizes; under 16px an iPhone zooms the page into a field.
 */
export const COMPUTER_FIELDS = "[&_.text-left]:text-start! [&_.text-right]:text-end! [&_[role=switch]]:[direction:ltr] [&_fieldset]:min-w-0 [&_.text-xs]:text-[14px] [&_.text-sm]:text-[16px] [&_input]:text-[16px]! [&_textarea]:text-[16px]! [&_select]:text-[16px]!";

interface EditSheetProps {
    open: boolean;
    onClose: () => void;
    title: string;
    /** Everything reads, nothing changes. */
    readOnly?: boolean;
    className?: string;
    children: ReactNode;
    "data-testid"?: string;
}

/** One group of a product's fields: what changes in it waits for «احفظ» with the rest, so the button under it only closes. */
export function EditSheet({ readOnly = false, className, children, ...sheet }: EditSheetProps) {
    const { t } = useLanguage();
    return (
        <PhoneSheet
            {...sheet}
            footer={(
                <div className="px-4 pt-2" style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}>
                    <button type="button" onClick={sheet.onClose} className="min-h-[58px] w-full rounded-[22px] bg-foreground text-[18px] font-extrabold text-background active:scale-[0.99]">
                        {t("phone.number.done")}
                    </button>
                </div>
            )}
        >
            <fieldset disabled={readOnly} className={cn("min-w-0", className)}>{children}</fieldset>
        </PhoneSheet>
    );
}
