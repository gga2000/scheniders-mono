"use client";

import { HILL_TONES, HillChart } from "@scheniders/ui/hill-chart";
import { RollingNumber } from "@scheniders/ui/rolling-number";
import { NUMBER_FACE } from "@/components/goals/number-face";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { dateWords } from "@/lib/goals/day-words";
import { hourWords } from "@/lib/goals/hour-words";
import type { RecordWin } from "@/lib/goals/records";
import { dayHill } from "@/lib/goals/shop-day";
import { cn } from "@/lib/utils";
import { WinCard } from "./win-card";

const { sky, hill, mark } = HILL_TONES.red;

/** An hour that beat every hour before it, in gold on the hill of its day. */
export function BestHourMoment({ win, onClose }: { win: Extract<RecordWin, { kind: "hour" }>; onClose: () => void }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const { points } = dayHill(win.hours, win.hour, (h) => hourWords(t, h));
    return (
        <WinCard colour={sky} ground={hill} onClose={onClose} story="hour" className="w-[440px]">
            <div className="flex items-center gap-5 px-7 pt-7">
                <span className={cn("shrink-0 text-[84px] font-bold leading-none", NUMBER_FACE)} style={{ color: mark }}>
                    <RollingNumber value={win.orders} from={win.before.orders} />
                </span>
                <div className="min-w-0 flex-1 text-left" dir={dir}>
                    <h2 className={cn("text-[28px] font-bold leading-tight", NUMBER_FACE)}>{t("wins.hour.title")}</h2>
                    <p className="text-[15px] font-medium">{t("wins.hour.body", { count: win.orders, hour: hourWords(t, win.hour) })}</p>
                    <p className="text-[14px] text-white/90">{t("wins.record.before", { old: win.before.orders, day: dateWords(language, win.before.day, win.day) })}</p>
                </div>
            </div>
            <HillChart points={points} label={t("goals.chart")} highlight={points.length - 1} draw className="h-[190px]" />
        </WinCard>
    );
}
