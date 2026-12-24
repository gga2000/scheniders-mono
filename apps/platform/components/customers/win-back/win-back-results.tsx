"use client";

import { HILL_TONES, HillChart } from "@scheniders/ui/hill-chart";
import { useLanguage } from "@/hooks/use-language";
import type { WinBackDay } from "@/hooks/use-win-back";
import { cn, formatCount, formatIQD } from "@/lib/utils";
import { DISPLAY } from "./win-back-look";

/** What the messages brought back in 28 days, on the red hill. */
export function WinBackResults({ results }: { results: WinBackDay["results"] }) {
    const { t, language } = useLanguage();
    const points = results.weeks.map((value, week) => ({ value, label: t(`winBack.week.${week}`) }));
    return (
        <section aria-label={t("winBack.results.title")} className="flex min-h-[380px] flex-col overflow-hidden rounded-[22px] text-white" style={{ background: HILL_TONES.red.sky }}>
            <div className="px-5 pt-5">
                <h2 className="font-bold">{t("winBack.results.title")}</h2>
                <p data-win-back-returned className={cn("text-[60px] font-bold leading-[1.1] tabular-nums", DISPLAY)}>{formatCount(results.returned)}</p>
                {results.messages === 0 ? (
                    <p className="mt-1 text-[15px] leading-6">{t("winBack.results.none")}</p>
                ) : (
                    <>
                        <p className="text-[15px]">{t("winBack.results.of", { count: formatCount(results.messages) })}</p>
                        <p className={cn("mt-3 text-[25px] font-bold leading-tight text-[#ffd29a]", DISPLAY)}><bdi>{formatIQD(results.sales, language)}</bdi></p>
                        <p className="text-sm">{t("winBack.results.sales")}</p>
                    </>
                )}
                <p className="mt-3 text-[13px] leading-5 text-white/90">{t("winBack.results.how")}</p>
            </div>
            {/* A pixel past the edge: a height that is not whole would leave a red line under the hill. */}
            <div className="-mb-px mt-2 min-h-40 flex-1">
                <HillChart points={points} label={t("winBack.results.chart")} highlight={results.returned > 0 ? points.length - 1 : undefined} />
            </div>
        </section>
    );
}
