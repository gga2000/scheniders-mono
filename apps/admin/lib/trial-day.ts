import { dayNumber } from "@/lib/baghdad-day";

/**
 * The one way the console counts a trial's days, on the Baghdad calendar:
 * the day a shop signs up is Day 1, whatever the hour, and midnight in
 * Baghdad starts Day 2. The 7-day track, the Trials list, its chips and the
 * planned calls all read it, so a shop has one day number everywhere. The
 * database's reminders count the same way (trial_reminders_send).
 */
export function trialDay(createdAt: string, now: Date | number): number {
  // A shop's clock a moment ahead of ours is still its first day.
  return Math.max(1, dayNumber(createdAt, now));
}

/**
 * The trial day each planned first-week call falls due on. The database sets
 * the due times (support_onboard_shops: at sign-up, 1 day and 3 days after);
 * these are only the numbers staff read.
 */
export const TRIAL_CALL_DAY = { welcome_call: 1, store_check: 2, first_order: 4 } as const;
