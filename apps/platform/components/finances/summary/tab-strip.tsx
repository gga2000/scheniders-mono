"use client";

import type { ReactNode } from "react";
import type { Format } from "@number-flow/react";
import { NumberTicker } from "@/components/ui/number-ticker";
import { cn } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";

const WHOLE: Format = { maximumFractionDigits: 0 };

/** A dinar amount inside a strip: the rolling number, then a quiet unit. In Arabic the pair reads right to left. */
export function StripMoney({ value }: { value: number }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <span dir={dir}>
            <bdi dir="ltr"><NumberTicker value={Math.round(value)} format={WHOLE} /></bdi>
            <span className="ms-1.5 text-[0.5em] font-medium text-stone-400">{t("common.iqd")}</span>
        </span>
    );
}

interface TabStripProps {
    /** Names the strip for screen readers. */
    name: string;
    label: string;
    hint: string;
    /** The one large lime figure. */
    figure: ReactNode;
    /** The quiet line under it: a change chip, a sentence. Its height is kept while it is null, so a loading strip does not jump. */
    note?: ReactNode;
    /** StripCells. */
    children: ReactNode;
    /** A button at the end of the strip. */
    action?: ReactNode;
    /** How many cells there are, so they share the row evenly. */
    cells: 2 | 3 | 4;
    testId: string;
}

/**
 * The dark strip that opens a tab of the Finances page: one figure in lime,
 * then the few that explain it. The Summary's own strip (finance-strip.tsx)
 * is a separate component on purpose; this one wears the same look.
 */
export function TabStrip({ name, label, hint, figure, note, children, action, cells, testId }: TabStripProps) {
    return (
        <section
            aria-label={name}
            className="flex items-stretch rounded-2xl bg-stone-900 px-6 py-5 text-stone-50 shadow-lg shadow-black/10 ring-1 ring-white/5 max-xl:flex-col max-xl:gap-4 dark:bg-[#1d1c1a] dark:ring-white/10"
            data-testid={testId}
        >
            <div className="shrink-0 pe-7 max-xl:self-start max-xl:pe-0" title={hint}>
                <div className="text-[13px] text-stone-400">{label}</div>
                <div className="mt-1 whitespace-nowrap text-[42px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-[#dcfb3a] max-md:text-[#ffd29a]">
                    {figure}
                </div>
                {note !== undefined && <div className="mt-2 flex min-h-[18px] items-center gap-2 text-[12px] text-stone-400">{note}</div>}
            </div>
            <div
                className={cn(
                    "grid min-w-0 flex-1 items-center max-xl:gap-x-6 max-xl:gap-y-4 max-xl:border-t max-xl:border-white/10 max-xl:pt-4 max-md:grid-cols-2",
                    cells === 4 ? "grid-cols-4" : cells === 3 ? "grid-cols-3" : "grid-cols-2",
                )}
            >
                {children}
            </div>
            {action && <div className="flex shrink-0 items-center ps-4 max-xl:ps-0">{action}</div>}
        </section>
    );
}
