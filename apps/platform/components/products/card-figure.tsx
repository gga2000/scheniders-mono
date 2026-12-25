import type { LucideIcon } from "lucide-react";

/** A small boxed number at the foot of a product card: pieces sold, revenue. */
export function CardFigure({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
    return (
        <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-lg border border-[var(--card-border)] bg-[var(--background)] px-2 py-1">
            <Icon className="h-3 w-3 shrink-0 text-[var(--foreground-muted)]" aria-hidden />
            <div className="flex min-w-0 flex-col leading-tight">
                <span className="truncate text-xs font-semibold tabular-nums text-foreground" title={value}>
                    {value}
                </span>
                <span className="text-[11px] text-muted">{label}</span>
            </div>
        </div>
    );
}
