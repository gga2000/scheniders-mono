import { z } from "zod";
import { dayOf } from "@/lib/baghdad-day";

/**
 * The money desk's Today tab (Ali's yes 29 Nov, r1): money in for one Baghdad
 * day by how it came and by staff person, receipts refused, credit above
 * receipts and free days given (admin_money_in_day, 20261129230113), to close
 * the day against the Qi and Zain apps.
 */

export const MONEY_IN_DAY_KEY = ["admin", "money-desk", "today"] as const;

/** How money came in, in the order the tab lists them. */
export const MONEY_SOURCES = ["qi_card", "zain_cash", "qi_online", "by_hand", "other"] as const;
export type MoneySource = (typeof MONEY_SOURCES)[number];

export const MONEY_SOURCE_LABELS: Record<MoneySource, string> = {
  qi_card: "Qi Card receipts",
  zain_cash: "Zain Cash receipts",
  qi_online: "Qi Card in the app",
  by_hand: "Added by staff",
  other: "Other",
};

/** The same rows in Arabic, for the pages that offer it. Qi Card and Zain Cash keep their names. */
export const MONEY_SOURCE_LABELS_AR: Record<MoneySource, string> = {
  qi_card: "وصولات Qi Card",
  zain_cash: "وصولات Zain Cash",
  qi_online: "Qi Card من التطبيق",
  by_hand: "ضافها الموظفين",
  other: "غيرها",
};

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** A day the tab may ask for: a real Baghdad day, today or before. */
export const moneyDaySchema = z
  .string()
  .regex(DAY_KEY, "A day is written YYYY-MM-DD")
  .refine((day) => {
    const at = Date.parse(`${day}T12:00:00+03:00`);
    return !Number.isNaN(at) && dayOf(at) === day;
  }, "That day is not on the calendar")
  .refine((day) => day <= dayOf(Date.now()), "Pick today or an earlier day");

const staffDaySchema = z.object({
  admin_user_id: z.string(),
  receipts_count: z.number(),
  receipts_iqd: z.number(),
  by_hand_count: z.number(),
  by_hand_iqd: z.number(),
  refused_count: z.number(),
  gifts_count: z.number(),
  gift_days: z.number(),
  gift_worth_iqd: z.number(),
});

/** One day as admin_money_in_day returns it. */
export const moneyInDayAnswerSchema = z.object({
  day: z.string(),
  today: z.string(),
  total_iqd: z.number(),
  by_source: z.array(z.object({ source: z.enum(MONEY_SOURCES), count: z.number(), iqd: z.number() })),
  qi_test_reversed_iqd: z.number(),
  /** Top-ups staff took back; not in the answer until 20261224162211 is live. */
  taken_back_iqd: z.number().default(0),
  by_staff: z.array(staffDaySchema),
  gifts: z.object({ count: z.number(), days: z.number(), worth_iqd: z.number() }),
  refused_count: z.number(),
  above_receipt_iqd: z.number(),
  waiting_now: z.number(),
});

/** What GET /api/money-desk/today answers: each staff row names the person. */
export const moneyInDaySchema = moneyInDayAnswerSchema.extend({
  by_staff: z.array(staffDaySchema.extend({ name: z.string() })),
});
export type MoneyInDay = z.infer<typeof moneyInDaySchema>;

/** Every source, in order, with nothing for one that brought nothing that day. */
export function sourceRows(day: Pick<MoneyInDay, "by_source">): { source: MoneySource; count: number; iqd: number }[] {
  return MONEY_SOURCES.map((source) => day.by_source.find((row) => row.source === source) ?? { source, count: 0, iqd: 0 });
}

/** The transfer receipts decided that day, added or refused. */
export function receiptsDecided(day: Pick<MoneyInDay, "by_source" | "refused_count">): number {
  return sourceRows(day).reduce((sum, { source, count }) => (source === "qi_card" || source === "zain_cash" ? sum + count : sum), day.refused_count);
}
