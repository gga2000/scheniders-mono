"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { PhoneSheet } from "./phone-sheet";

interface PhoneActionSheetProps {
    open: boolean;
    onClose: () => void;
    title: string;
    children: ReactNode;
    "data-testid"?: string;
}

/** A short sheet of choices over a phone screen: a title, then rows under the thumb. */
export function PhoneActionSheet(props: PhoneActionSheetProps) {
    return <PhoneSheet {...props} className="max-h-[88dvh]" />;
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
