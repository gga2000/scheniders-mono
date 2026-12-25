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
import { ENOUGH_VISITS, floats, readPage } from "@/lib/block-numbers";
import { SectionTile } from "./section-tile";
import { BLOCK_NUMBER_DAYS, useBlockNumbers, type BlockNumberDays } from "@/hooks/use-block-numbers";

const S = STRINGS.block_numbers;
const DAY_LABEL = { 1: S.today, 7: S.week, 30: S.month } as const;

/** The shoppers still on the page, as a shape that narrows from block to
 *  block: as wide as those who reached this one, then in to the next. */
function crowdShape(here: number, next: number): string {
    return `M0 0H${here}V45C${here} 78 ${next} 66 ${next} 100H0Z`;
}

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
        // The next block down the page, not a hidden or floating one between.
        const below = sections.findIndex((s, i) => i > at && s.enabled && !floats(s));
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
                    <span data-testid="block-numbers-visits" className="text-sm font-bold text-foreground tabular-nums">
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
                    <ol className="overflow-hidden rounded-xl border border-(--card-border) bg-(--card-bg)">
                        {reading.rows.map(({ section, reached, tapped }, i) => {
                            const isStop = reading.stop?.id === section.id;
                            const next = reading.rows.slice(i + 1).find((r) => r.reached !== null)?.reached;
                            return (
                                <li
                                    key={section.id}
                                    data-testid={`block-number-${section.id}`}
                                    data-stop={isStop ? "true" : undefined}
                                >
                                    <div className="relative isolate">
                                        {reached !== null && (
                                            <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 -z-10 size-full">
                                                <path d={crowdShape(reached, next ?? reached)} className={isStop ? "fill-[#d91f36]/20" : "fill-[#e8cfa6]/45 dark:fill-[#e8cfa6]/15"} />
                                            </svg>
                                        )}
                                        <button
                                            type="button"
                                            aria-pressed={selectedSectionId === section.id}
                                            onClick={() => onSelectSection?.(section.id)}
                                            className={cn(
                                                "flex min-h-16 w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-foreground/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40",
                                                !section.enabled && "opacity-55",
                                            )}
                                        >
                                            <SectionTile category={getManifestEntry(section.type)?.category ?? "unknown"} />
                                            <span className="min-w-0 flex-1">
                                                <span className="block truncate text-sm font-semibold text-foreground">{nameOf(section)}</span>
                                                <span className="block text-xs text-foreground/70 tabular-nums">
                                                    {reached === null
                                                        ? t(!section.enabled ? S.hidden : floats(section) ? S.floats : S.not_counted, locale)
                                                        : tFormat(S.tapped, locale, { percent: String(tapped) })}
                                                </span>
                                            </span>
                                            {reached !== null && (
                                                <span className="shrink-0 text-right">
                                                    <span className={cn("block text-xl font-bold leading-6 tabular-nums", isStop ? "text-[#b3152a] dark:text-red-400" : "text-foreground")}>{reached}%</span>
                                                    <span className="block text-[11px] leading-4 text-foreground/70">{t(S.reached, locale)}</span>
                                                </span>
                                            )}
                                        </button>
                                    </div>
                                    {isStop && reading.stop ? (
                                        <div className="bg-[#d91f36] px-3 py-3.5 text-white">
                                            <p className="text-left! text-sm font-bold">{t(S.stop_here, locale)}</p>
                                            <p data-testid="block-numbers-tip" className="text-left! mt-0.5 text-pretty text-xs leading-5">
                                                {tFormat(reading.stop.canMoveDown ? S.tip_move : S.tip_fix, locale, { percent: String(reading.stop.left) })}
                                            </p>
                                            {reading.stop.canMoveDown && (
                                                <button
                                                    type="button"
                                                    data-testid="block-numbers-move"
                                                    onClick={() => moveDown(section.id)}
                                                    className="mt-2.5 inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-bold text-[#1d1715] hover:bg-white/90"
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
