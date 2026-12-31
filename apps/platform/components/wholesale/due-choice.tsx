"use client";

import { useLanguage } from "@/hooks/use-language";
import { dayAfter } from "@/lib/wholesale/days";
import { cn } from "@/lib/utils";
import { CHOICE, FIELD } from "./look";

const LONGEST = 730;

/** The day a supplier wants his money: a few by name, any other from the calendar, or none written. */
export function DueChoice({ from, least, value, onPick }: { from: string; least: string; value: string | null; onPick: (day: string | null) => void }) {
    const { t } = useLanguage();
    const days = [[null, t("wholesale.owe.noDay")], [dayAfter(from, 14), t("wholesale.promise.twoWeeks")], [dayAfter(from, 30), t("wholesale.write.month")], [dayAfter(from, 60), t("wholesale.owe.twoMonths")]] as const;
    return (
        <div className="grid gap-2">
            <div className="flex flex-wrap gap-1.5">
                {days.map(([day, words]) => <button key={words} type="button" aria-pressed={value === day} onClick={() => onPick(day)} className={cn(CHOICE, "px-3")}>{words}</button>)}
            </div>
            <input type="date" aria-label={t("wholesale.promise.other")} value={value ?? ""} min={least} max={dayAfter(from, LONGEST)} onChange={(e) => onPick(e.target.value || null)} className={cn(FIELD, "dark:[color-scheme:dark]")} />
        </div>
    );
}
