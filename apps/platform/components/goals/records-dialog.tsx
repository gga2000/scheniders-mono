"use client";

import { ImageDown } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@scheniders/ui/dialog";
import { HILL_TONES, HillChart } from "@scheniders/ui/hill-chart";
import { balooArabic, balooDigits } from "@/app/fonts/baloo";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { dateWords, dayWords, monthWords, WEEKDAY_KEYS } from "@/lib/goals/day-words";
import { hourWords } from "@/lib/goals/hour-words";
import { liveRecords, type ShopRecords } from "@/lib/goals/records";
import { dayHill, type ShopDay } from "@/lib/goals/shop-day";
import { addDaysToDayKey } from "@/lib/order-window";
import { monthEnd } from "@/lib/orders/date-presets";
import { cn } from "@/lib/utils";
import { useGoalUi } from "./goal-ui-store";
import { MonthHill } from "./month-hill";
import { NUMBER_FACE } from "./number-face";
import { RecordTile } from "./record-tile";

const { red, night } = HILL_TONES;
const BURGUNDY = "#6a2a35";
const SAND = "#e8cfa6";
/** The hours after a record hour that stay on its hill, so it stands as a top and not as an edge. */
const HOURS_AFTER = 3;

/** Every record the shop holds, today included, beside the hill of a month. */
export function RecordsDialog({ records, today, onClose }: { records: ShopRecords; today: ShopDay; onClose: () => void }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const live = liveRecords(records, today);
    const { hour, day, week, month } = live;
    const tellStory = useGoalUi((ui) => ui.tellStory);
    const hill = hour && dayHill(hour.hours, Math.min(23, hour.hour + HOURS_AFTER), (h) => hourWords(t, h));

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent data-testid="records-dialog" className={cn("own-colours md:max-w-[1120px]", balooArabic.variable, balooDigits.variable)}>
                <div className="flex items-center justify-between gap-4 pr-12">
                    <div className="text-left" dir={dir}>
                        <DialogTitle className={cn("text-[34px] font-bold leading-tight text-foreground", NUMBER_FACE)}>{t("records.title")}</DialogTitle>
                        <DialogDescription className="text-[15px] text-muted">
                            {live.since && t("records.since", { day: dateWords(language, live.since, today.day) })}
                        </DialogDescription>
                    </div>
                    <button
                        type="button"
                        onClick={() => {
                            onClose();
                            tellStory("day");
                        }}
                        data-testid="records-story"
                        className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-[#1d1715] px-5 text-[14px] font-bold text-white hover:bg-[#3a302c] dark:bg-primary dark:text-primary-foreground dark:hover:bg-[var(--button-primary-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d91f36]"
                    >
                        <ImageDown className="size-4" aria-hidden="true" />
                        <span dir={dir}>{t("story.make")}</span>
                    </button>
                </div>
                <div className="mt-5 grid gap-3 lg:grid-cols-[1.15fr_1fr]">
                    <MonthHill records={live} onOpen={onClose} />
                    <div className="grid min-w-0 grid-cols-2 content-between gap-3">
                        {day && (
                            <RecordTile
                                testId="record-day" title={t("records.day")} orders={day.orders} when={dayWords(language, day.day, today.day)}
                                range={[day.day, day.day]} colour={BURGUNDY} ink={[red.mark, "#ffffff"]} onOpen={onClose}
                            />
                        )}
                        {month && (
                            <RecordTile
                                testId="record-month" title={t("records.month")} orders={month.orders} when={monthWords(language, month.day, today.day)}
                                range={[month.day, monthEnd({ year: Number(month.day.slice(0, 4)), month: Number(month.day.slice(5, 7)) - 1 })]}
                                colour={SAND} ink={["#c9252f", red.hill]} onOpen={onClose}
                            />
                        )}
                        {hour && hill && (
                            <div className="col-span-2 grid">
                                <RecordTile
                                    testId="record-hour" title={t("records.hour")} orders={hour.orders}
                                    when={`${hourWords(t, hour.hour)}، ${dayWords(language, hour.day, today.day)}`}
                                    range={[hour.day, hour.day]} colour={red.sky} ink={["#ffffff", "#ffffff"]} onOpen={onClose}
                                >
                                    <HillChart points={hill.points} label={t("records.hour")} highlight={hill.best} className="h-[168px]" />
                                </RecordTile>
                            </div>
                        )}
                        {week && (
                            <div className="col-span-2 grid">
                                <RecordTile
                                    testId="record-week" title={t("records.week")} orders={week.orders}
                                    when={t("records.fromTo", { from: dateWords(language, week.day, today.day), to: dateWords(language, addDaysToDayKey(week.day, 6), today.day) })}
                                    range={[week.day, addDaysToDayKey(week.day, 6)]} colour={night.sky} ink={["#ffffff", "#ffffff"]} onOpen={onClose}
                                >
                                    <HillChart
                                        tone="night" points={week.days.map((value, i) => ({ value, label: t(WEEKDAY_KEYS[i]) }))} label={t("records.week")}
                                        highlight={week.days.indexOf(Math.max(...week.days))} className="h-[180px]"
                                    />
                                </RecordTile>
                            </div>
                        )}
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
