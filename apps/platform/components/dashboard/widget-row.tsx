"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { openSpans } from "@/lib/analytics/dashboard-quiet";
import { cn } from "@/lib/utils";

export interface QuietLine {
    icon: LucideIcon;
    title: string;
    /** What the card waits for, in a few words. */
    why: string;
    action?: { label: string; onClick: () => void };
}

export interface RowCard {
    key: string;
    /** Columns of 12 when every card of the row has data. */
    span: 3 | 4 | 5 | 7 | 8;
    className?: string;
    /** Set when the card has nothing to show yet: it becomes this line (one for each card in a stack). */
    quiet?: QuietLine | QuietLine[] | false;
    children: ReactNode;
}

// Written out so Tailwind finds them.
const XL: Record<number, string> = { 3: "xl:col-span-3", 4: "xl:col-span-4", 5: "xl:col-span-5", 6: "xl:col-span-6", 7: "xl:col-span-7", 8: "xl:col-span-8", 12: "xl:col-span-12" };
const MD: Record<number, string> = { 4: "md:col-span-4", 6: "md:col-span-6", 12: "md:col-span-12" };

/** A row of dashboard cards; the ones with no data yet are thin lines under it. */
export function WidgetRow({ cards, from = "xl" }: {
    cards: RowCard[];
    /** The width at which the cards stand side by side. */
    from?: "md" | "xl";
}) {
    const spans = openSpans(cards.map((c) => c.span), cards.map((c) => !c.quiet));
    const open = cards.flatMap((card, i) => (card.quiet ? [] : [{ card, span: spans[i] }]));
    const lines = cards.flatMap((card) => (card.quiet ? [card.quiet].flat() : []));
    return (
        <>
            {open.length > 0 && (
                <div className={cn("grid grid-cols-1 gap-6", from === "md" ? "md:grid-cols-12" : "xl:grid-cols-12")}>
                    {open.map(({ card, span }) => (
                        <div key={card.key} className={cn("min-w-0", (from === "md" ? MD : XL)[span], card.className)}>{card.children}</div>
                    ))}
                </div>
            )}
            {lines.length > 0 && (
                <div className="flex flex-wrap gap-3">
                    {/* Side by side where the words fit, else one under the other. */}
                    {lines.map((line) => <QuietCard key={line.title} {...line} className="flex-[1_1_360px]" />)}
                </div>
            )}
        </>
    );
}

/** A card with nothing to say yet, as one thin line. */
export function QuietCard({ icon: Icon, title, why, action, className }: QuietLine & { className?: string }) {
    return (
        <section data-quiet-card aria-label={title} className={cn("flex min-h-12 min-w-0 items-center gap-2.5 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] px-4 py-2", className)}>
            <Icon className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
            <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2.5">
                <h3 className="text-sm font-semibold text-foreground">{title}</h3>
                <p className="text-xs text-muted">{why}</p>
            </div>
            {action && (
                <button type="button" onClick={action.onClick} className="shrink-0 rounded-full border border-[var(--card-border)] px-3 py-1 text-xs font-semibold text-foreground hover:bg-[var(--background)]">
                    {action.label}
                </button>
            )}
        </section>
    );
}
