"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { BotSwitch } from "./bot-switch";

export type BotRowTone = "blue" | "amber" | "pink" | "slate";

const TONE: Record<BotRowTone, string> = {
    blue: "bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300",
    amber: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
    pink: "bg-pink-100 text-pink-700 dark:bg-pink-500/15 dark:text-pink-300",
    slate: "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300",
};

/**
 * One automatic message in the panel: its icon on a thin line that joins the
 * messages in the order they go, its name and time chips, when it goes, its
 * last-30-day numbers, and its own switch.
 */
export function BotRow({
    icon: Icon,
    tone,
    name,
    chips,
    when,
    note,
    stats,
    checked,
    onChange,
    switchLabel,
    disabled,
    line,
    testId,
}: {
    icon: LucideIcon;
    tone: BotRowTone;
    name: string;
    chips?: ReactNode;
    when: string;
    /** A plain warning under "when" (what another switch changes for this one). */
    note?: string | null;
    stats: string;
    checked: boolean;
    onChange: (next: boolean) => void;
    switchLabel: string;
    disabled: boolean;
    /** Draw the line down to the next row. */
    line: boolean;
    testId: string;
}) {
    return (
        <div data-testid={testId} className="relative grid grid-cols-[34px_minmax(0,1fr)_auto] items-start gap-x-3 px-[18px] py-3 max-md:grid-cols-[44px_minmax(0,1fr)_auto]">
            {line && <span aria-hidden="true" className="absolute start-[34px] top-12 -bottom-3 w-0.5 max-md:start-[39px] max-md:top-14 bg-stone-100 dark:bg-white/10" />}
            <span className={cn("relative z-[1] inline-flex h-[34px] w-[34px] items-center justify-center rounded-full max-md:h-11 max-md:w-11", TONE[tone])}>
                <Icon className="h-[17px] w-[17px] max-md:h-5 max-md:w-5" strokeWidth={2.2} aria-hidden="true" />
            </span>
            <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[15px] font-extrabold leading-snug text-foreground max-md:text-[17px]">{name}</span>
                    {/* On a phone the chips get a line of their own: two of them never fit beside the name. */}
                    {chips && <span className="contents max-md:flex max-md:basis-full max-md:flex-wrap max-md:gap-2">{chips}</span>}
                </div>
                <div className="mt-0.5 text-[13px] leading-snug text-stone-600 max-md:text-[15px] dark:text-stone-300">{when}</div>
                {note && <div className="mt-0.5 text-[12.5px] font-semibold leading-snug text-amber-700 max-md:text-[14px] dark:text-amber-400">{note}</div>}
                <div className="mt-1 text-[12px] tabular-nums text-muted-foreground max-md:text-[14px]">{stats}</div>
            </div>
            <span className="pt-1.5">
                <BotSwitch size="sm" checked={checked} onChange={onChange} label={switchLabel} disabled={disabled} />
            </span>
        </div>
    );
}
