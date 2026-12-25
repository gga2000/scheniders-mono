"use client";

import { HILL_TONES, HillChart } from "@scheniders/ui/hill-chart";
import { RollingNumber } from "@scheniders/ui/rolling-number";
import { NUMBER_FACE } from "@/components/goals/number-face";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { dateWords } from "@/lib/goals/day-words";
import type { RecordWin } from "@/lib/goals/records";
import { cn } from "@/lib/utils";
import { WinCard } from "./win-card";

/** Today beat every day of its month, or every day there was: the last point of the month's hill. */
export function BestDayMoment({ win, onClose }: { win: Extract<RecordWin, { kind: "day" }>; onClose: () => void }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const tone = win.ever ? "night" : "red";
    const points = win.days.map((value, i) => (value > 0 ? { value, label: String(i + 1) } : { value, label: "", text: "" }));
    return (
        <WinCard colour={HILL_TONES[tone].sky} ground={HILL_TONES[tone].hill} onClose={onClose} story={win.ever ? "day" : undefined} className="w-[480px]">
            <div className="flex items-center gap-5 px-7 pt-7">
                <span className={cn("shrink-0 text-[84px] font-bold leading-none", NUMBER_FACE)} style={{ color: HILL_TONES[tone].mark }}>
                    <RollingNumber value={win.orders} from={win.before.orders} />
                </span>
                <div className="min-w-0 flex-1 text-left" dir={dir}>
                    <h2 className={cn("text-[28px] font-bold leading-tight", NUMBER_FACE)}>{t(win.ever ? "wins.day.ever" : "wins.day.title")}</h2>
                    <p className="text-[15px] font-medium">{t("wins.day.body", { count: win.orders })}</p>
                    <p className="text-[14px] text-white/90">{t("wins.record.before", { old: win.before.orders, day: dateWords(language, win.before.day, win.day) })}</p>
                </div>
            </div>
            <HillChart tone={tone} points={points} label={t("wins.day.chart")} highlight={points.length - 1} draw className="h-[200px]" />
        </WinCard>
    );
}
