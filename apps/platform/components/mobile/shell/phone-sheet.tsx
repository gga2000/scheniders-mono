"use client";

import { AnimatePresence } from "framer-motion";
import { X } from "lucide-react";
import type { ReactNode, Ref } from "react";
import { BottomSheetContent, BottomSheetGrip, Dialog, DialogTitle } from "@scheniders/ui/dialog";
import { balooArabic } from "@/app/fonts/baloo";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { PHONE_DISPLAY } from "./phone-look";

/** A round button in a sheet's header, the size of its X. */
export const SHEET_BUTTON = "grid h-11 w-11 shrink-0 place-items-center rounded-full bg-foreground/[0.06] text-foreground active:scale-95";

interface PhoneSheetProps {
    open: boolean;
    onClose: () => void;
    title: string;
    /** Right after the title: how many. */
    beside?: ReactNode;
    /** Round buttons before the X. */
    actions?: ReactNode;
    /** Stays under the title while the body scrolls: what picks the list. */
    pinned?: ReactNode;
    className?: string;
    bodyClassName?: string;
    /** The part that scrolls. */
    bodyRef?: Ref<HTMLDivElement>;
    /** Stays under the body, down to the phone's own bottom edge: what finishes the sheet. */
    footer?: ReactNode;
    /** Where the focus goes once the sheet is gone; without it, back to what opened the sheet. */
    onCloseAutoFocus?: (event: Event) => void;
    children: ReactNode;
    "data-testid"?: string;
}

/**
 * The frame of a phone sheet: a title over a body that scrolls. It opens over
 * the page or over another sheet; the grip, the dim behind it and the X all
 * close it. Nothing in it is mounted while it is closed.
 */
export function PhoneSheet({ open, onClose, title, beside, actions, pinned, className, bodyClassName, bodyRef, footer, onCloseAutoFocus, children, "data-testid": testId }: PhoneSheetProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
            <AnimatePresence>
                {open && (
                    <BottomSheetContent flush onClose={onClose} onCloseAutoFocus={onCloseAutoFocus} aria-describedby={undefined} data-testid={testId} className={cn(balooArabic.variable, "max-h-[92dvh]", className)}>
                        <BottomSheetGrip className="shrink-0 px-5 pb-3 pt-3">
                            <span aria-hidden="true" className="mx-auto block h-1.5 w-10 rounded-full bg-foreground/15" />
                            <div dir={dir} className="mt-3 flex items-center gap-2">
                                <div className="flex min-w-0 flex-1 items-center gap-2">
                                    <DialogTitle className={cn(PHONE_DISPLAY, "min-w-0 text-[22px] font-bold leading-tight tracking-normal")}>{title}</DialogTitle>
                                    {beside}
                                </div>
                                {actions}
                                <button type="button" onClick={onClose} aria-label={t("common.close")} className={SHEET_BUTTON}>
                                    <X className="h-5 w-5" aria-hidden="true" />
                                </button>
                            </div>
                        </BottomSheetGrip>
                        {pinned && <div dir={dir} className="shrink-0">{pinned}</div>}
                        <div
                            ref={bodyRef}
                            dir={dir}
                            className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain px-4", bodyClassName)}
                            style={{ paddingBottom: footer ? "1.25rem" : "max(1.25rem, env(safe-area-inset-bottom))" }}
                        >
                            {children}
                        </div>
                        {footer && <div dir={dir} className="shrink-0">{footer}</div>}
                    </BottomSheetContent>
                )}
            </AnimatePresence>
        </Dialog>
    );
}
