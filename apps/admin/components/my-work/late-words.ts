import type { ConsoleLang } from "@/lib/console-lang";
import { daysAr, hoursAr, minutesAr } from "@/lib/format";

/** How late, in whole minutes, hours or days: "Late 1 h", "متأخر 25 دقيقة". */
export function lateWords(dueAt: string, now: Date, lang: ConsoleLang): string {
  const ar = lang === "ar";
  const minutes = Math.max(1, Math.floor((now.getTime() - new Date(dueAt).getTime()) / 60_000));
  if (minutes < 60) return ar ? `متأخر ${minutesAr(minutes)}` : `Late ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return ar ? `متأخر ${hoursAr(hours)}` : `Late ${hours} h`;
  const days = Math.floor(hours / 24);
  return ar ? `متأخر ${daysAr(days)}` : `Late ${days} days`;
}
