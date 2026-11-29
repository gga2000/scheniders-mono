import { z } from "zod";
import { formatMonth } from "@/lib/format";

/**
 * What Revenue shows beside the fees and never adds into them (money desk r2,
 * r3, admin_given_away_months in 20261129225951): the free days given each
 * Baghdad month and what they were worth, the credit approved above what a
 * receipt said, and what shops below zero still owe today (fees earned, not
 * paid yet).
 */

/** Revenue shows six months, and what was given away for the same six. */
export const REVENUE_MONTHS_SHOWN = 6;

const givenAwayMonthSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/),
  gifts: z.number().int(),
  free_days: z.number().int(),
  free_days_worth_iqd: z.number(),
  above_receipt_count: z.number().int(),
  above_receipt_iqd: z.number(),
});

export const givenAwaySchema = z.object({
  months: z.array(givenAwayMonthSchema),
  owed_now_iqd: z.number(),
  owed_shops: z.number().int(),
});

export interface GivenAwayMonth {
  /** "Nov 2026", the label the fees by month use. */
  month: string;
  gifts: number;
  freeDays: number;
  freeDaysWorthIqd: number;
  aboveReceiptCount: number;
  aboveReceiptIqd: number;
}

export interface GivenAway {
  months: GivenAwayMonth[];
  owedNowIqd: number;
  owedShops: number;
}

/** The database's answer, cut to the months Revenue shows. */
export function givenAwayView(raw: z.infer<typeof givenAwaySchema>): GivenAway {
  return {
    months: raw.months.slice(-REVENUE_MONTHS_SHOWN).map((m) => ({
      month: formatMonth(m.month),
      gifts: m.gifts,
      freeDays: m.free_days,
      freeDaysWorthIqd: m.free_days_worth_iqd,
      aboveReceiptCount: m.above_receipt_count,
      aboveReceiptIqd: m.above_receipt_iqd,
    })),
    owedNowIqd: raw.owed_now_iqd,
    owedShops: raw.owed_shops,
  };
}
