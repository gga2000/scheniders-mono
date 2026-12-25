import { z } from "zod";

/**
 * The automatic trial reminders (admin app package 2, idea 4). Each goes to
 * the shop's owner as a line in the merchant app's bell, pushed to the phone,
 * from the hourly job trial_reminders_send (20261216020000). All start OFF;
 * only a super admin switches one on. A shop never gets the same reminder
 * twice, never two on one day, and none outside 10 AM to 9 PM Baghdad time.
 */

export const TRIAL_REMINDERS = ["day1_welcome", "day3_next_step", "day6_ends_tomorrow", "day8_locked"] as const;
export type TrialReminderKey = (typeof TRIAL_REMINDERS)[number];

export const TRIAL_REMINDER_INFO: Record<
  TrialReminderKey,
  { day: number; title: { en: string; ar: string }; when: { en: string; ar: string }; says: string }
> = {
  day1_welcome: {
    day: 1,
    title: { en: "Welcome", ar: "أهلاً بيك" },
    when: { en: "Day 1 or 2 of the trial", ar: "باليوم 1 أو 2 من التجربة" },
    says: "أهلاً بيك بـ Fermi. ابدأ بأول منتج، والخطوات كلها بصفحة الخطوات.",
  },
  day3_next_step: {
    day: 3,
    title: { en: "Your next step", ar: "خطوتك الجاية" },
    when: { en: "Day 3 or 4, only if there is no product or no order yet", ar: "باليوم 3 أو 4، بس إذا ماكو منتج أو ماكو طلب" },
    says: "باقيلك خطوة حتى يوصلك أول طلب: ضيف أول منتج / انشر رابط متجرك.",
  },
  day6_ends_tomorrow: {
    day: 6,
    title: { en: "Trial ends tomorrow", ar: "التجربة تخلص باچر" },
    when: { en: "The day before the trial ends, if not paid", ar: "قبل نهاية التجربة بيوم، إذا ما دفع" },
    says: "تجربتك تخلص باچر. ادفع باقتك حتى تبقى أدواتك شغالة.",
  },
  day8_locked: {
    day: 8,
    title: { en: "Store locked, how to pay", ar: "المتجر واكف، شلون تدفع" },
    when: { en: "Within 3 days of the lock after the trial", ar: "خلال 3 أيام من وكفة المتجر بعد التجربة" },
    says: "تجربتك خلصت. ادفع باقتك وترجع كل أدواتك.",
  },
};

/** What the merchant app already shows a trial shop on its own, before any of these is switched on. */
export const ALREADY_GOES_OUT: { en: string; ar: string }[] = [
  { en: "The trial banner in the app, with the days left", ar: "شريط التجربة بالتطبيق، بيه الأيام الباقية" },
  { en: "The trial report from day 5, and when the trial ends", ar: "تقرير التجربة من اليوم 5، ولما تخلص" },
  { en: "3 more days, once, for a shop that is all set up but got no order", ar: "3 أيام زيادة، مرة وحدة، لمتجر كامل بس ما إجاه طلب" },
  { en: "The lock screen with how to pay", ar: "شاشة الوكفة وبيها شلون يدفع" },
  { en: "Staff calls planned for day 1, 2 and 4, and the day before the trial ends", ar: "اتصالات الفريق المخططة باليوم 1 و2 و4، وقبل نهاية التجربة بيوم" },
];

export const trialReminderRowSchema = z.object({
  key: z.enum(TRIAL_REMINDERS),
  is_on: z.boolean(),
  changed_by_email: z.string().nullable(),
  changed_at: z.string().nullable(),
  sent_30d: z.number().int().nonnegative(),
  opened_30d: z.number().int().nonnegative(),
  last_sent_at: z.string().nullable(),
});
export const trialReminderRowsSchema = z.array(trialReminderRowSchema);
export type TrialReminderRow = z.infer<typeof trialReminderRowSchema>;

export const trialReminderSwitchSchema = z.object({ key: z.enum(TRIAL_REMINDERS), on: z.boolean() });
