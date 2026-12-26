"use client";

import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const TONE = {
    calm: { box: "bg-foreground/[0.045]", tile: "bg-foreground/[0.07] text-foreground" },
    info: { box: "bg-blue-50 dark:bg-blue-400/10", tile: "bg-blue-100 text-blue-900 dark:bg-blue-400/20 dark:text-blue-100" },
    warn: { box: "bg-amber-50 dark:bg-amber-400/10", tile: "bg-amber-400 text-amber-950" },
    danger: { box: "bg-red-50 dark:bg-red-500/10", tile: "bg-red-600 text-white" },
    gold: { box: "bg-[#ffd29a]/30 dark:bg-[#ffd29a]/10", tile: "bg-[#ffd29a] text-[#1d1715]" },
};

interface PhoneNoteProps {
    icon: LucideIcon;
    tone?: keyof typeof TONE;
    title: ReactNode;
    text?: ReactNode;
    /** A button at the end of the line. */
    action?: { label: string; onClick: () => void; pressed?: boolean };
    /** Said to a screen reader at once. */
    alert?: boolean;
    className?: string;
    "data-testid"?: string;
}

/** One thing worth knowing, in one line on a phone's sheet: what it is, a detail under it, and the one thing to do about it. */
export function PhoneNote({ icon: Icon, tone = "calm", title, text, action, alert = false, className, "data-testid": testId }: PhoneNoteProps) {
    const { box, tile } = TONE[tone];
    return (
        <div role={alert ? "alert" : undefined} data-testid={testId} className={cn("flex min-h-[60px] items-center gap-3 rounded-[22px] p-2", box, className)}>
            <span aria-hidden="true" className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-full", tile)}><Icon className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1 py-0.5">
                <span className="block text-[16px] font-bold leading-snug text-foreground">{title}</span>
                {text && <span className="block text-[14px] leading-snug text-[var(--foreground-muted)]">{text}</span>}
            </span>
            {action && (
                <button type="button" onClick={action.onClick} aria-pressed={action.pressed} className="min-h-11 shrink-0 rounded-full bg-[var(--card-bg)] px-4 text-[15px] font-bold text-foreground active:scale-[0.97]">
                    {action.label}
                </button>
            )}
        </div>
    );
}
