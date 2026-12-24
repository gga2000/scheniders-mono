"use client";

// =====================================================================
// BlockNumbers — where shoppers stop, beside each block of the page
// =====================================================================
// The other face of the page's block list: the same blocks in the same
// order, each with how many visits reached it and how many tapped it. The
// one that loses the most shoppers is marked, and can go one step lower
// from here. Counted on the live store (storefront blocks-beacon).
// =====================================================================

import { useState } from "react";
import { ArrowDown, Footprints, RefreshCw } from "lucide-react";
import { arrayMove } from "@dnd-kit/sortable";
import type { LocaleCode, SectionInstance } from "@scheniders/shared";
import { cn } from "@/lib/utils";
import { STRINGS, t, tFormat } from "@/lib/editor-i18n";
import { getManifestEntry, sectionDisplayName } from "@/lib/sections-manifest";
import { ENOUGH_VISITS, readPage } from "@/lib/block-numbers";
import { BLOCK_NUMBER_DAYS, useBlockNumbers, type BlockNumberDays } from "@/hooks/use-block-numbers";

const S = STRINGS.block_numbers;
const DAY_LABEL = { 1: S.today, 7: S.week, 30: S.month } as const;

export interface BlockNumbersProps {
    tenantId: string | undefined;
    /** The page as the store names it: a system page id or a custom slug. */
    page: string;
    sections: SectionInstance[];
    onChange: (next: SectionInstance[]) => void;
    onSelectSection?: (id: string) => void;
    selectedSectionId?: string | null;
    locale: LocaleCode;
}

export function BlockNumbers({
    tenantId,
    page,
    sections,
    onChange,
    onSelectSection,
    selectedSectionId,
    locale,
}: BlockNumbersProps): React.ReactElement {
    const [days, setDays] = useState<BlockNumberDays>(7);
    const { data, isError, isPending, refetch } = useBlockNumbers(tenantId, page, days);
    const reading = data && data.visits > 0 ? readPage(sections, data) : null;
    const nameOf = (s: SectionInstance): string => {
        const manifest = getManifestEntry(s.type);
        return s.label?.trim() || (manifest ? sectionDisplayName(manifest, locale) : s.type);
    };

    const moveDown = (id: string): void => {
        const at = sections.findIndex((s) => s.id === id);
        // The next block shoppers see, not a hidden one between them.
        const below = sections.findIndex((s, i) => i > at && s.enabled);
        if (at >= 0 && below > at) onChange(arrayMove(sections, at, below));
    };

    return (
        <div data-testid="block-numbers" className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
                <div role="group" aria-label={t(S.period, locale)} className="flex gap-1">
                    {BLOCK_NUMBER_DAYS.map((d) => (
                        <button
                            key={d}
                            type="button"
                            aria-pressed={days === d}
                            data-testid={`block-numbers-days-${d}`}
                            onClick={() => setDays(d)}
                            className={cn(
                                "h-8 rounded-full px-3 text-xs font-semibold",
                                days === d ? "bg-foreground text-background" : "text-muted-foreground hover:bg-black/5 hover:text-foreground",
                            )}
                        >
                            {t(DAY_LABEL[d], locale)}
                        </button>
                    ))}
                </div>
                {data ? (
                    <span data-testid="block-numbers-visits" className="text-xs font-medium text-muted-foreground tabular-nums">
                        {tFormat(S.visits, locale, { count: data.visits.toLocaleString("en-US") })}
                    </span>
                ) : null}
            </div>

            {isError ? (
                <div className="flex flex-col items-center gap-3 rounded-xl border border-(--card-border) bg-(--card-bg) px-4 py-8 text-center">
                    <p className="text-sm text-foreground">{t(S.error, locale)}</p>
                    <button type="button" onClick={() => void refetch()} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-(--card-border) px-3 text-xs font-semibold text-foreground">
                        <RefreshCw className="size-3.5" aria-hidden="true" />
                        {t(S.retry, locale)}
                    </button>
                </div>
            ) : isPending ? (
                <ul aria-busy="true" className="flex flex-col gap-2">
                    {sections.map((s) => (
                        <li key={s.id} className="h-16 rounded-xl bg-muted" />
                    ))}
                </ul>
            ) : !reading ? (
                <div data-testid="block-numbers-empty" className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-(--card-border) px-4 py-10 text-center">
                    <Footprints className="size-7 text-foreground/40" aria-hidden="true" />
                    <p className="text-sm font-semibold text-foreground">{t(S.empty_title, locale)}</p>
                    <p className="text-xs text-muted-foreground">{t(S.empty_hint, locale)}</p>
                </div>
            ) : (
                <>
                    <ol className="flex flex-col gap-2">
                        {reading.rows.map(({ section, reached, tapped }) => {
                            const isStop = reading.stop?.id === section.id;
                            return (
                                <li
                                    key={section.id}
                                    data-testid={`block-number-${section.id}`}
                                    data-stop={isStop ? "true" : undefined}
                                    className={cn(
                                        "rounded-xl border bg-(--card-bg)",
                                        isStop ? "border-red-600" : "border-(--card-border)",
                                        !section.enabled && "opacity-55",
                                    )}
                                >
                                    <button
                                        type="button"
                                        aria-pressed={selectedSectionId === section.id}
                                        onClick={() => onSelectSection?.(section.id)}
                                        className="block w-full rounded-xl px-3 py-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                                    >
                                        <span className="flex items-baseline justify-between gap-3">
                                            <span className="min-w-0 truncate text-sm font-semibold text-foreground">{nameOf(section)}</span>
                                            <span className="shrink-0 text-sm font-bold text-foreground tabular-nums">
                                                {reached === null
                                                    ? t(section.enabled ? S.not_counted : S.hidden, locale)
                                                    : tFormat(S.reached, locale, { percent: String(reached) })}
                                            </span>
                                        </span>
                                        {reached !== null && (
                                            <>
                                                <span aria-hidden="true" className="mt-2 block h-2 overflow-hidden rounded-full bg-muted">
                                                    <span className={cn("block h-full rounded-full", isStop ? "bg-red-600" : "bg-foreground/70")} style={{ width: `${reached}%` }} />
                                                </span>
                                                <span className="mt-1.5 flex justify-between gap-3 text-xs">
                                                    <span className="font-semibold text-red-700 dark:text-red-400">{isStop ? t(S.stop_here, locale) : ""}</span>
                                                    <span className="text-muted-foreground tabular-nums">{tFormat(S.tapped, locale, { percent: String(tapped) })}</span>
                                                </span>
                                            </>
                                        )}
                                    </button>
                                    {isStop && reading.stop ? (
                                        <div className="mx-3 mb-3 border-t border-(--card-border) pt-2.5">
                                            <p data-testid="block-numbers-tip" className="text-xs text-foreground">
                                                {tFormat(reading.stop.canMoveDown ? S.tip_move : S.tip_fix, locale, { percent: String(reading.stop.left) })}
                                            </p>
                                            {reading.stop.canMoveDown && (
                                                <button
                                                    type="button"
                                                    data-testid="block-numbers-move"
                                                    onClick={() => moveDown(section.id)}
                                                    className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-lg bg-foreground px-3 text-xs font-semibold text-background"
                                                >
                                                    <ArrowDown className="size-3.5" aria-hidden="true" />
                                                    {t(S.move_down, locale)}
                                                </button>
                                            )}
                                        </div>
                                    ) : null}
                                </li>
                            );
                        })}
                    </ol>
                    {reading.orderChanged || (data && data.visits < ENOUGH_VISITS) ? (
                        <p data-testid="block-numbers-note" className="text-xs text-muted-foreground">
                            {t(reading.orderChanged ? S.order_changed : S.few_visits, locale)}
                        </p>
                    ) : null}
                </>
            )}
        </div>
    );
}
