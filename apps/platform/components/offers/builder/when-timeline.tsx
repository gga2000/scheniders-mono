"use client";

import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

const DAY = 86_400_000;
/** Today in Baghdad, yyyy-mm-dd. */
const baghdadToday = (): string => new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 10);
const dayNumber = (day: string): number => Math.round(Date.parse(`${day}T00:00:00Z`) / DAY);
const shown = (day: string): string => day.replaceAll("-", "/");

/**
 * When the offer runs, drawn as a line from today: the stretch it runs is
 * ink, an open end fades out, and the day count sits under it.
 */
export function WhenTimeline({ startsOn, endsOn }: { startsOn: string | null; endsOn: string | null }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const today = dayNumber(baghdadToday());
    const start = Math.max(today, startsOn ? dayNumber(startsOn) : today);
    const end = endsOn ? dayNumber(endsOn) : null;
    const span = Math.max(1, (end ?? start + 30) - today);
    const from = ((start - today) / span) * 100;
    const days = end !== null ? Math.max(0, end - start + 1) : null;
    return (
        <div className="flex flex-col gap-3 rounded-2xl bg-[var(--card-border)]/25 p-4" data-testid="ob-when-line">
            <div className="flex items-center justify-between text-xs font-semibold tabular-nums">
                <span className="text-left" dir={dir}>
                    {t("ob.when.today")}
                </span>
                <span className="text-muted">{endsOn ? shown(endsOn) : "∞"}</span>
            </div>
            <div className="relative h-2.5 rounded-full bg-[var(--card-border)]">
                <span
                    className={cn(
                        "absolute inset-y-0 right-0 rounded-full transition-[left] duration-300",
                        end !== null ? "bg-[var(--ink)] dark:bg-[#EFFF00]" : "bg-gradient-to-r from-[var(--ink)] to-transparent dark:from-[#EFFF00]",
                    )}
                    style={{ left: `${Math.min(100, from)}%` }}
                />
                <span className="absolute -top-1 left-0 h-[18px] w-[18px] -translate-x-1/2 rounded-full border-[3px] border-[var(--ink)] bg-[#EFFF00]" aria-hidden="true" />
            </div>
            <p className="text-left text-sm font-semibold" dir={dir}>
                {days !== null ? t("ob.when.days", { n: days }) : t("ob.when.openEnd")}
                {startsOn && start > today && <span className="ms-2 text-xs font-normal text-muted tabular-nums">{shown(startsOn)}</span>}
            </p>
        </div>
    );
}
