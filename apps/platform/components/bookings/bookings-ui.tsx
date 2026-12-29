"use client";

import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { CONTACT_WEEKDAY_NAMES, addDays, clock12, dayPart, weekdayOf } from "@scheniders/shared";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export const CARD = "rounded-[24px] border border-[var(--card-border)] bg-[var(--card-bg)]";
export const FIELD =
    "h-12 w-full rounded-2xl border border-[var(--card-border)] bg-transparent px-4 text-sm text-foreground outline-none focus:border-[var(--ink)] dark:focus:border-primary";
export const PRIMARY_BTN =
    "inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-[var(--ink)] px-5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50 dark:bg-primary dark:text-primary-foreground";
export const QUIET_BTN =
    "inline-flex h-12 items-center justify-center gap-2 rounded-2xl border border-[var(--card-border)] px-5 text-sm font-semibold text-foreground hover:bg-[var(--card-hover,transparent)] disabled:opacity-50";

type T = (key: string, vars?: Record<string, string | number>) => string;

/** A pill that is on or off, for services, people, days and times. */
export function Chip({
    on,
    onClick,
    children,
    disabled,
    testId,
}: {
    on: boolean;
    onClick: () => void;
    children: ReactNode;
    disabled?: boolean;
    testId?: string;
}) {
    return (
        <button
            type="button"
            aria-pressed={on}
            disabled={disabled}
            data-testid={testId}
            onClick={onClick}
            className={cn(
                "inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold disabled:opacity-40",
                on
                    ? "border-[var(--ink)] bg-[var(--ink)] text-white dark:border-primary dark:bg-primary dark:text-primary-foreground"
                    : "border-[var(--card-border)] text-foreground",
            )}
        >
            {on && <Check className="h-4 w-4" aria-hidden="true" />}
            {children}
        </button>
    );
}

/** «اليوم» / «باچر» / «الخميس». */
export function dayName(date: string, today: string, language: Locale, t: T): string {
    if (date === today) return t("bookings.today");
    if (date === addDays(today, 1)) return t("bookings.tomorrow");
    return CONTACT_WEEKDAY_NAMES[weekdayOf(date)][language];
}

/** «30/11». */
export function dayMonth(date: string): string {
    return `${Number(date.slice(8, 10))}/${Number(date.slice(5, 7))}`;
}

/** «10:30 الصبح», the clock kept left to right. */
export function TimeText({ start, t, className }: { start: number; t: T; className?: string }) {
    return (
        <span className={className} dir="auto">
            <bdi dir="ltr" className="tabular-nums">
                {clock12(start)}
            </bdi>{" "}
            {t(`bookings.part.${dayPart(start)}`)}
        </span>
    );
}
