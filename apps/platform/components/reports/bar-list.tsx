"use client";

import { cn } from "@/lib/utils";
import { useTextDir } from "@/hooks/use-language";

export interface BarListRow {
    key: string;
    label: string;
    /** A second, quieter line under the label (a city, a unit). */
    note?: string;
    value: number;
    /** The figure written at the end of the row. */
    shown: string;
    /** A small figure beside it, such as a share. */
    detail?: string;
    /** The row the sentence above the list is about. */
    highlight?: boolean;
}

interface BarListProps {
    rows: BarListRow[];
    /** Tailwind background for every bar except the highlighted one. */
    color: string;
    testId?: string;
}

/** Ranked rows with a thin bar, the same shape as the summary's insight cards but full size. */
export function BarList({ rows, color, testId }: BarListProps) {
    const dir = useTextDir();
    const max = Math.max(1, ...rows.map((r) => r.value));
    return (
        <ul className="grid gap-3" data-testid={testId}>
            {rows.map((r) => (
                <li
                    key={r.key}
                    className="grid grid-cols-[minmax(0,200px)_minmax(0,1fr)_104px] items-center gap-3 text-[13px]"
                    data-row={r.key}
                >
                    <span className="min-w-0 text-left" dir={dir}>
                        <span className="block truncate text-foreground" title={r.label}>{r.label}</span>
                        {r.note && <span className="block truncate text-[12px] text-muted"><bdi>{r.note}</bdi></span>}
                    </span>
                    <span className="relative h-2 overflow-hidden rounded-full bg-stone-500/15" aria-hidden="true">
                        <span
                            className={cn("absolute inset-y-0 start-0 rounded-full", r.highlight ? "bg-stone-900 dark:bg-[#dcfb3a]" : color)}
                            style={{ width: `${(r.value / max) * 100}%` }}
                        />
                    </span>
                    <span className="flex items-baseline justify-end gap-2 tabular-nums">
                        <span className="font-semibold text-foreground">{r.shown}</span>
                        {r.detail && <span className="w-9 text-end text-muted"><bdi>{r.detail}</bdi></span>}
                    </span>
                </li>
            ))}
        </ul>
    );
}
