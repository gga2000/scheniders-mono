// How long a battery keeps a home going: the energy in it, less what the
// inverter eats, over what the lit things draw. An estimate, and the section
// says so.

import type { LocaleCode } from "@scheniders/shared";
import { say } from "../say";

const KEPT = 0.85;

export interface Store {
  /** Energy, in watt-hours. */
  wh: number;
  /** The most it can feed at once. */
  max_watts: number;
}

/** Hours, or null when what is on is more than it can feed. */
export function hoursOf({ wh, max_watts }: Store, watts: number): number | null {
  if (watts <= 0 || watts > max_watts) return null;
  return (wh * KEPT) / watts;
}

/** «6 ساعات»; quarters of an hour under one, whole hours above. */
export function hoursText(hours: number, locale: LocaleCode): string {
  if (hours < 1) {
    const minutes = Math.max(5, Math.floor((hours * 60) / 5) * 5);
    return say(locale, `${minutes} دقيقة`, `${minutes} minutes`, `${minutes} خولەک`);
  }
  const whole = Math.floor(hours);
  if (whole >= 48) {
    const days = Math.floor(whole / 24);
    return say(locale, days === 2 ? "يومين" : `${days} ${days <= 10 ? "أيام" : "يوم"}`, `${days} days`, `${days} ڕۆژ`);
  }
  if (whole === 1) return say(locale, "ساعة", "1 hour", "1 کاتژمێر");
  if (whole === 2) return say(locale, "ساعتين", "2 hours", "2 کاتژمێر");
  return say(locale, `${whole} ${whole <= 10 ? "ساعات" : "ساعة"}`, `${whole} hours`, `${whole} کاتژمێر`);
}
