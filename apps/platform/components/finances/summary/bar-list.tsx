import type { ReactNode } from "react";

export interface BarRow {
    key: string;
    label: string;
    /** What the bar measures; the longest bar is the largest amount. */
    amount: number;
    color: string;
    /** The figure at the end of the bar. */
    value: ReactNode;
    /** A quieter figure after it: the share, the count. */
    aside?: ReactNode;
}

/** One bar per row, biggest first: name, bar, figure. Every row lines up with the ones above. */
export function BarList({ rows }: { rows: readonly BarRow[] }) {
    const biggest = Math.max(0, ...rows.map((r) => r.amount));
    return (
        <ul className="grid grid-cols-[minmax(0,auto)_minmax(48px,1fr)_auto_auto] items-center gap-x-4 gap-y-3.5">
            {rows.map((row) => (
                <li key={row.key} className="contents" data-bar={row.key}>
                    <span className="flex min-w-0 items-center gap-2 text-[13.5px] font-medium text-foreground">
                        <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: row.color }} aria-hidden="true" />
                        <bdi className="truncate" title={row.label}>{row.label}</bdi>
                    </span>
                    <span className="h-2.5 overflow-hidden rounded-full bg-black/5 dark:bg-white/10" aria-hidden="true">
                        <span
                            className="block h-full min-w-1 rounded-full"
                            style={{ width: `${biggest > 0 ? (row.amount / biggest) * 100 : 0}%`, background: row.color }}
                        />
                    </span>
                    <span className="whitespace-nowrap text-right text-[14px] font-semibold text-foreground">{row.value}</span>
                    <span className="whitespace-nowrap text-right text-[12.5px] tabular-nums text-muted">{row.aside}</span>
                </li>
            ))}
        </ul>
    );
}
