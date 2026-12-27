"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** An input inside a PhoneField. The row itself shows where the typing goes; the app's yellow focus ring would cut across it. */
export const PHONE_INPUT = "block w-full min-w-0 resize-none rounded-[10px] bg-transparent px-1.5 pb-2.5 pt-0.5 text-[18px] font-bold leading-snug text-foreground shadow-none! outline-none! ring-0! placeholder:font-medium placeholder:text-[var(--foreground-muted)] placeholder:opacity-70";

/** Fields that belong together, joined in one rounded block with a line between them. */
export function PhoneFields({ children, className }: { children: ReactNode; className?: string }) {
    return <div className={cn("divide-y divide-[var(--card-border)] rounded-[24px] bg-foreground/[0.045]", className)}>{children}</div>;
}

interface PhoneFieldProps {
    /** The input this row belongs to. */
    htmlFor?: string;
    label: ReactNode;
    /** Beside the label: that it may stay empty. */
    aside?: ReactNode;
    /** What was typed cannot be used as it is. */
    refused?: boolean;
    /** Under the field: what is wrong with it, or what it means. */
    note?: ReactNode;
    /** The input, and what marks it (FillMark), as direct children. */
    children: ReactNode;
    className?: string;
}

/** One field on a phone: its name, small, over what is typed, big. The whole row opens it. */
export function PhoneField({ htmlFor, label, aside, refused = false, note, children, className }: PhoneFieldProps) {
    const Name = htmlFor ? "label" : "span";
    return (
        <div data-error={refused || undefined} className={cn("relative transition-colors first:rounded-t-[24px] last:rounded-b-[24px] focus-within:bg-foreground/[0.05]", refused && "bg-red-500/[0.06] focus-within:bg-red-500/[0.1]", className)}>
            <Name htmlFor={htmlFor} className={cn("flex items-center gap-1.5 px-4 pt-2.5 text-[13px] font-bold", refused ? "text-red-700 dark:text-red-300" : "text-[var(--foreground-muted)]")}>
                {label}
                {aside && <span className="font-medium opacity-80">{aside}</span>}
            </Name>
            <div className="relative isolate mx-2.5">{children}</div>
            {note && <div className="px-4 pb-2.5 text-[14px] font-semibold leading-snug empty:hidden">{note}</div>}
        </div>
    );
}
