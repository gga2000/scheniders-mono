"use client";

import { AnimatePresence } from "framer-motion";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { BottomSheetContent, BottomSheetGrip, Dialog, DialogTitle } from "@scheniders/ui/dialog";
import { balooArabic } from "@/app/fonts/baloo";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { PHONE_DISPLAY } from "./phone-look";

interface PhoneActionSheetProps {
    open: boolean;
    onClose: () => void;
    title: string;
    children: ReactNode;
    "data-testid"?: string;
}

/**
 * A short sheet of choices over a phone screen: a title, then rows under the
 * thumb. It opens over the page or over another sheet; the grip, the dim
 * behind it and the X all close it.
 */
export function PhoneActionSheet({ open, onClose, title, children, "data-testid": testId }: PhoneActionSheetProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
            <AnimatePresence>
                {open && (
                    <BottomSheetContent flush onClose={onClose} aria-describedby={undefined} data-testid={testId} className={cn(balooArabic.variable, "max-h-[88dvh]")}>
                        <BottomSheetGrip className="shrink-0 px-5 pb-3 pt-3">
                            <span aria-hidden="true" className="mx-auto block h-1.5 w-10 rounded-full bg-foreground/15" />
                            <div dir={dir} className="mt-3 flex items-center justify-between gap-3">
                                <DialogTitle className={cn(PHONE_DISPLAY, "min-w-0 text-[22px] font-bold leading-tight tracking-normal")}>{title}</DialogTitle>
                                <button type="button" onClick={onClose} aria-label={t("common.close")} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-foreground/[0.06] text-foreground active:scale-95">
                                    <X className="h-5 w-5" />
                                </button>
                            </div>
                        </BottomSheetGrip>
                        <div dir={dir} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4" style={{ paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }}>
                            {children}
                        </div>
                    </BottomSheetContent>
                )}
            </AnimatePresence>
        </Dialog>
    );
}

interface PhoneActionRowProps {
    icon?: ReactNode;
    label: string;
    /** What it does, or why it cannot be pressed, under the label. */
    hint?: ReactNode;
    /** At the far end of the row: a lock, a check, a date. */
    trailing?: ReactNode;
    /** Colours of the icon's tile; plain without it. */
    tile?: string;
    danger?: boolean;
    selected?: boolean;
    disabled?: boolean;
    onClick: () => void;
}

/** One choice of a PhoneActionSheet. */
export function PhoneActionRow({ icon, label, hint, trailing, tile, danger = false, selected = false, disabled = false, onClick }: PhoneActionRowProps) {
    return (
        <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            aria-pressed={selected || undefined}
            className={cn(
                "flex min-h-[60px] w-full items-center gap-3 rounded-[20px] px-2.5 py-1.5 text-start active:bg-foreground/[0.06] disabled:opacity-45",
                selected && "bg-foreground/[0.06]",
            )}
        >
            {icon && (
                <span aria-hidden="true" className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-[14px] [&_svg]:h-5 [&_svg]:w-5", tile ?? (danger ? "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300" : "bg-foreground/[0.06] text-foreground"))}>
                    {icon}
                </span>
            )}
            <span className="min-w-0 flex-1">
                <span className={cn("block text-[17px] font-bold leading-snug", danger ? "text-red-700 dark:text-red-300" : "text-foreground")}>{label}</span>
                {hint && <span className="block text-[14px] leading-snug text-[var(--foreground-muted)]">{hint}</span>}
            </span>
            {trailing}
        </button>
    );
}
