import { baghdadHour } from "@/lib/analytics/dashboard-calculations";
import { BAGHDAD_UTC_OFFSET_HOURS } from "@/lib/order-window";

type Translate = (key: string, vars?: Record<string, string | number>) => string;

/** The part of the day an hour is called by: «5 العصر», «9 بالليل». */
function dayPart(hour: number): string {
    if (hour < 5) return "night";
    if (hour < 12) return "morning";
    if (hour < 15) return "noon";
    if (hour < 18) return "afternoon";
    if (hour < 20) return "sunset";
    return "evening";
}

export function hourWords(t: Translate, hour: number, minutes?: number): string {
    const twelve = hour % 12 || 12;
    return t("goals.hour", {
        hour: minutes === undefined ? twelve : `${twelve}:${String(minutes).padStart(2, "0")}`,
        part: t(`goals.part.${dayPart(hour)}`),
    });
}

/** The Baghdad clock time something happened, in words. */
export function timeWords(t: Translate, at: string): string {
    const when = new Date(at);
    // Iraq's offset is whole hours, so the minutes are UTC's own.
    return hourWords(t, (when.getUTCHours() + BAGHDAD_UTC_OFFSET_HOURS) % 24, when.getUTCMinutes());
}

export const hourNow = (): number => baghdadHour(new Date());
