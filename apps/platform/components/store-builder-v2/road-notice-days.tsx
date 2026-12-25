"use client";

// =====================================================================
// RoadNoticeDays — the days a road notice runs, picked on a strip
// =====================================================================
// The next twelve days as tiles: press the last day and every day the notice
// runs lights up. The first day, and a last day further away, open the
// browser's own calendar.
// =====================================================================

import { CalendarDays } from "lucide-react";
import type { ContactWeekday, LocaleCode } from "@scheniders/shared";
import { baghdadDate } from "@scheniders/shared/booking";
import { cn } from "@/lib/utils";
import { STRINGS, t as tx } from "@/lib/editor-i18n";

const S = STRINGS.road_notice;
const DAYS_SHOWN = 12;
const WEEKDAYS: ContactWeekday[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

/** 27/12: the short date beside a weekday. */
export const shortDate = (day: string): string => `${Number(day.slice(8))}/${Number(day.slice(5, 7))}`;

function DateButton({ label, value, min, max, testId, onPick, className, children }: {
    label: string;
    value: string;
    min?: string;
    max?: string;
    testId: string;
    onPick: (day: string | undefined) => void;
    className?: string;
    children: React.ReactNode;
}): React.ReactElement {
    return (
        <span className={cn("relative focus-within:ring-2 focus-within:ring-primary/40", className)}>
            {children}
            <input
                type="date"
                aria-label={label}
                data-testid={testId}
                value={value}
                min={min}
                max={max}
                onClick={(e) => e.currentTarget.showPicker()}
                onChange={(e) => onPick(e.target.value || undefined)}
                className="absolute inset-0 size-full cursor-pointer opacity-0"
            />
        </span>
    );
}

export interface RoadNoticeDaysProps {
    from: string | undefined;
    until: string | undefined;
    now: Date;
    locale: LocaleCode;
    onChange: (patch: { from?: string | undefined; until?: string | undefined }) => void;
}

export function RoadNoticeDays({ from, until, now, locale, onChange }: RoadNoticeDaysProps): React.ReactElement {
    const days = Array.from({ length: DAYS_SHOWN }, (_, i) => baghdadDate(now.getTime() + i * 86_400_000));
    const today = days[0];
    const first = from && from > today ? from : today;
    const further = until !== undefined && until > days[DAYS_SHOWN - 1];
    return (
        <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-3">
                <span className="text-left! text-sm font-semibold text-foreground">{tx(S.until, locale)}</span>
                <DateButton
                    label={tx(S.from, locale)}
                    value={from ?? today}
                    max={until}
                    testId="road-from"
                    onPick={(day) => onChange({ from: day })}
                    className="inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 text-xs text-muted-foreground hover:bg-foreground/5"
                >
                    <CalendarDays className="size-3.5" aria-hidden="true" />
                    <span>
                        {tx(S.from, locale)} <b className="font-semibold text-foreground">{first === today ? tx(S.today, locale) : shortDate(first)}</b>
                    </span>
                </DateButton>
            </div>
            <div role="group" aria-label={tx(S.until, locale)} className="grid auto-cols-[minmax(2.75rem,1fr)] grid-flow-col gap-1 overflow-x-auto p-0.5">
                {days.map((day) => {
                    const last = day === until;
                    const runs = until !== undefined && day >= first && day <= until;
                    return (
                        <button
                            key={day}
                            type="button"
                            aria-pressed={last}
                            disabled={day < first}
                            data-testid={`road-day-${day}`}
                            onClick={() => onChange({ until: day })}
                            className={cn(
                                "flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-35",
                                last ? "bg-amber-950 text-amber-50" : runs ? "bg-amber-200 text-amber-950" : "bg-(--background-soft) text-foreground hover:bg-foreground/10",
                            )}
                        >
                            <span className="text-[10px] leading-4">{tx(STRINGS.delivery_times[WEEKDAYS[new Date(`${day}T12:00:00Z`).getUTCDay()]], locale)}</span>
                            <span className="text-sm font-bold leading-5 tabular-nums">{Number(day.slice(8))}</span>
                        </button>
                    );
                })}
                <DateButton
                    label={tx(S.other_day, locale)}
                    value={until ?? ""}
                    min={first}
                    testId="road-until"
                    onPick={(day) => onChange({ until: day })}
                    className={cn(
                        "flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg",
                        further ? "bg-amber-950 text-amber-50" : "border border-dashed border-foreground/25 text-muted-foreground hover:border-foreground/60",
                    )}
                >
                    <CalendarDays className="size-4" aria-hidden="true" />
                    {further && <span className="text-xs font-bold tabular-nums">{shortDate(until)}</span>}
                </DateButton>
            </div>
        </div>
    );
}
