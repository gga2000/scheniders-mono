"use client";

import { Pencil, Trophy } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { GoalSpan } from "@/lib/goals/goal-top";
import { PillSwitch } from "./pill-switch";

const BAND_BUTTON =
    "inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-white/15 px-3.5 text-[14px] font-semibold hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

export interface GoalBandHeadProps {
    /** Left out for people who may not change the goal. */
    onChange?: () => void;
    /** Left out while the shop is too new to have records. */
    onRecords?: () => void;
    /** Left out while the shop has only one of the two goals to show. */
    onSpan?: (span: GoalSpan) => void;
}

/** The first line of a goal's band: which goal it is, and what can be done about it. */
export function GoalBandHead({ span, onChange, onRecords, onSpan }: GoalBandHeadProps & { span: GoalSpan }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const titles = { day: t("goals.today"), month: t("month.title") };
    return (
        // Where its column is narrow it runs on over the free sky beside it, and can be pressed there.
        <div className="relative z-10 flex h-9 items-center gap-3">
            {onSpan
                ? <PillSwitch options={[{ id: "day", label: titles.day }, { id: "month", label: titles.month }]} value={span} onChange={onSpan} label={t("month.which")} testId="goal-span" />
                : <p dir={dir} className="text-[15px] font-semibold">{titles[span]}</p>}
            {onChange && (
                <button type="button" onClick={onChange} data-testid="goal-change" className={BAND_BUTTON}>
                    <Pencil className="size-3.5" aria-hidden="true" />
                    <span dir={dir}>{t("goals.change")}</span>
                </button>
            )}
            {onRecords && (
                <button type="button" onClick={onRecords} data-testid="records-open" className={BAND_BUTTON}>
                    <Trophy className="size-3.5" aria-hidden="true" />
                    <span dir={dir}>{t("records.title")}</span>
                </button>
            )}
        </div>
    );
}
