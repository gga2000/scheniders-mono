import type { Locale } from "@/lib/i18n";
import { formatTime } from "@/lib/order-format-utils";
import { formatBaghdadShortDate } from "@/lib/customer-format";
import { addDaysToDayKey, baghdadDayKey, toBaghdadDayKey } from "@/lib/order-window";
import { primeReasonIsUnknownCode } from "@/lib/prime/reasons";
import type { PrimeReasonNote } from "@/lib/prime/track";

type Translate = (key: string, vars?: Record<string, string | number>) => string;

/**
 * A Prime moment as the band and the panel say it, in Baghdad: "Today 10:42am",
 * "أمس 04:40 م", «13 تشرين الثاني · 08:24 م». Older days name their month like
 * every other date in the app (round 16 critic: «13/11» on the track lines).
 */
export function primeWhen(iso: string, t: Translate, language: Locale, now: number = Date.now()): string {
    const day = toBaghdadDayKey(iso);
    const time = formatTime(iso, language);
    if (!day || !time) return "";
    const today = baghdadDayKey(now);
    if (day === today) return t("orders.prime.when.today", { time });
    if (day === addDaysToDayKey(today, -1)) return t("orders.prime.when.yesterday", { time });
    return `${formatBaghdadShortDate(iso, language, new Date(now))} · ${time}`;
}

/**
 * Prime's answer in words: "customer not answering", "travelling · put off to
 * 2026-11-06". A code we have no label for yet says «سبب ما نعرفه», never the
 * code itself.
 */
export function primeReasonWords(note: PrimeReasonNote | null, t: Translate): string | null {
    if (!note) return null;
    const reason = note.reason !== null && primeReasonIsUnknownCode(note.reason) ? t("prime.reason.unknown") : note.reason;
    const parts = [reason, note.until ? t("orders.prime.postponedUntil", { date: note.until }) : null].filter((p): p is string => p !== null);
    return parts.length > 0 ? parts.join(" · ") : null;
}

/** Prime's answer as one line under the parcel: "Prime: customer not answering". */
export function primeReasonText(note: PrimeReasonNote | null, t: Translate): string | null {
    const reason = primeReasonWords(note, t);
    return reason === null ? null : t("orders.prime.primeSays", { reason });
}

/** A day Prime named (YYYY-MM-DD) in words: «اليوم», «باجر», else the date like everywhere in the app. */
export function primeDayLabel(day: string, t: Translate, language: Locale, now: number = Date.now()): string {
    const today = baghdadDayKey(now);
    if (day === today) return t("prime.day.today");
    if (day === addDaysToDayKey(today, 1)) return t("prime.day.tomorrow");
    return formatPrimeDay(day, language, now);
}

/** A day Prime named (YYYY-MM-DD) as «25 كانون الأول». */
export function formatPrimeDay(day: string, language: Locale, now: number = Date.now()): string {
    return formatBaghdadShortDate(`${day}T12:00:00+03:00`, language, new Date(now));
}
