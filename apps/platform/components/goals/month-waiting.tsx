"use client";

import { HILL_TONES } from "@scheniders/ui/hill-chart";
import { useLanguage } from "@/hooks/use-language";
import { GoalBandFrame } from "./goal-band-frame";
import type { GoalBandHeadProps } from "./goal-band-head";

/** The month's band while its numbers are on their way, or when they did not come. */
export function MonthWaiting({ onRetry, ...head }: GoalBandHeadProps & {
    /** Reads them again, once they have failed. */
    onRetry?: () => void;
}) {
    const { t } = useLanguage();
    return (
        <GoalBandFrame
            span="month"
            testId="month-waiting"
            label={t("month.title")}
            sky={HILL_TONES.dusk.sky}
            title={onRetry ? t("month.failed") : <span className="inline-block h-[0.75em] w-72 rounded-2xl bg-white/15 align-middle" />}
            line={onRetry && (
                <button type="button" onClick={onRetry} className="mt-2 h-10 rounded-full bg-white px-5 text-[14px] font-bold text-[#1d1715] hover:bg-white/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                    {t("month.retry")}
                </button>
            )}
            side={null}
            {...head}
        >
            {null}
        </GoalBandFrame>
    );
}
