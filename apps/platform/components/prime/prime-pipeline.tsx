"use client";

import { useLanguage, useTextDir } from "@/hooks/use-language";
import { primeAgeTone, type PrimeAgeTone, type PrimeBoard, type PrimeBoardList } from "@/lib/prime/board";
import { cn, formatIQD } from "@/lib/utils";


const SIDE_TONE = {
    amber: "border-[#F1DDBF] bg-[#FFFAF2] text-[#8A4B00] dark:border-amber-400/25 dark:bg-amber-400/[0.06] dark:text-amber-200",
    red: "border-[#F0C9C4] bg-[#FFF6F5] text-[#8F1D13] dark:border-rose-400/25 dark:bg-rose-500/[0.06] dark:text-rose-200",
} as const;

/** How long the oldest parcel waited. The chosen part is white in dark mode, so its chip keeps the light look. */
const AGE_TONE: Record<PrimeAgeTone, { light: string; dark: string }> = {
    ok: { light: "bg-black/[0.06]", dark: "dark:bg-white/10" },
    amber: { light: "bg-[#FEF3E2] text-[#8A4B00]", dark: "dark:bg-amber-400/20 dark:text-amber-200" },
    red: { light: "bg-[#FBEAE8] text-[#8F1D13]", dark: "dark:bg-rose-500/20 dark:text-rose-200" },
};

/**
 * «مسار طرودك هسه» as one thin line (round 1, idea v3): handed to Prime
 * today → at the branch → with the driver → delivered today. A stage with no
 * parcel is small grey text; one that holds parcels stands out with its
 * count, its cash and how long its oldest parcel has waited (amber past 3
 * days, red past 6). Postponed and coming back sit at the end of the line.
 * Every part opens its parcels in the list below.
 */
export function PrimePipeline({
    board,
    branchName,
    selected,
    onSelect,
    ages,
}: {
    board: PrimeBoard;
    branchName: string | null;
    selected: PrimeBoardList;
    onSelect: (list: PrimeBoardList) => void;
    /** Days the oldest parcel of a list has waited; absent for a list without one. */
    ages: Partial<Record<PrimeBoardList, number | null>>;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { lists, cash } = board;

    const stage = (list: PrimeBoardList, label: string, money: number | null) => {
        const count = lists[list].length;
        const age = ages[list] ?? null;
        const busy = count > 0;
        return (
            <button
                type="button"
                onClick={() => onSelect(list)}
                aria-pressed={selected === list}
                data-prime-stage={list}
                data-stage-busy={busy}
                className={cn(
                    "inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3 text-[13px] transition-colors",
                    busy ? "border-[1.5px] border-[var(--ink)] font-semibold text-foreground dark:border-white" : "text-muted hover:text-foreground",
                    selected === list && "bg-[var(--ink)] text-white dark:bg-white dark:text-[var(--ink)]",
                )}
            >
                <span dir={dir}>{label}</span>
                <b className="tabular-nums">{count}</b>
                {busy && money !== null && money > 0 && <span className="text-xs font-medium tabular-nums opacity-70 dark:opacity-100">· {formatIQD(money)}</span>}
                {busy && age !== null && age > 0 && (
                    <span data-prime-age={primeAgeTone(age)} className={cn("rounded-full px-1.5 py-px text-[11px] font-semibold", AGE_TONE[primeAgeTone(age)].light, selected !== list && AGE_TONE[primeAgeTone(age)].dark)}>
                        {t("prime.page.oldestAge", { count: age })}
                    </span>
                )}
            </button>
        );
    };
    const line = <span aria-hidden="true" className="h-0.5 min-w-3 flex-1 rounded-full bg-[#E4DED2] max-md:hidden dark:bg-white/10" />;
    const side = (list: PrimeBoardList, tone: keyof typeof SIDE_TONE, label: string) =>
        lists[list].length === 0 ? null : (
            <button
                key={list}
                type="button"
                onClick={() => onSelect(list)}
                aria-pressed={selected === list}
                data-prime-stage={list}
                className={cn("inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] font-semibold transition-shadow", SIDE_TONE[tone], selected === list && "shadow-[0_0_0_2px_currentColor]")}
            >
                {label}
                <b className="tabular-nums">{lists[list].length}</b>
            </button>
        );

    return (
        <section aria-label={t("prime.page.pipelineTitle")} className="flex flex-wrap items-center gap-x-2 gap-y-2 rounded-[22px] bg-[var(--card-bg)] shadow-[var(--card-shadow)] px-3 py-2">
            <div className="flex min-w-0 flex-[1_1_560px] items-center gap-1.5 max-md:flex-auto max-md:flex-wrap">
                {stage("handed_today", t("prime.page.handedToday"), cash.handed_today)}
                {line}
                {stage("at_branch", t("prime.page.atBranch", { branch: branchName ?? t("orders.prime.stop.branch") }), null)}
                {line}
                {stage("on_road", t("prime.page.onRoad"), null)}
                {line}
                {stage("delivered_today", t("prime.page.deliveredToday"), cash.delivered_today)}
            </div>
            <div className="flex shrink-0 items-center gap-2">
                {side("postponed", "amber", t("orders.prime.row.postponed"))}
                {side("returning", "red", t("orders.prime.row.returning"))}
            </div>
        </section>
    );
}
