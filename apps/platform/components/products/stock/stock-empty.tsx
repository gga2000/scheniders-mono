import type { LucideIcon } from "lucide-react";

/** A part of the Stock tab with nothing in it: what that means, in one line. */
export function StockEmpty({ icon: Icon, title, body }: { icon: LucideIcon; title: string; body: string }) {
    return (
        <div className="flex flex-col items-center gap-2 rounded-[28px] border border-[var(--card-border)] bg-[var(--card-bg)] px-6 py-14 text-center">
            <Icon className="h-8 w-8 text-muted" aria-hidden />
            <p className="text-lg font-bold text-foreground">{title}</p>
            <p dir="auto" className="max-w-md text-sm text-muted">
                {body}
            </p>
        </div>
    );
}
