import { z } from "zod";
import { dayOf, monthOf } from "@/lib/baghdad-day";
import { BONUS_BASE_IQD, BONUS_FROM_MONTH, BONUS_PER_PAYER_IQD, bonusMonths, onTeamAt, type PayingMerchants, type TeamMember } from "@/lib/paying-merchants";

/*
 * Team > Commissions, for a super admin: each person's staff pay of one
 * Baghdad month and the mark that it was paid (Ali, 24 Dec 2026). The amount
 * is the one the Paying page shows (bonusMonths): 250,000 plus 1,000 for every
 * shop paying at the month's end. The marks are kept by the database
 * (admin_staff_pay_mark and admin_staff_pay_undo, 20261224201032).
 */

export const monthKeySchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Pick a month.");

const paymentSchema = z.object({
  id: z.string(),
  amount_iqd: z.number(),
  /** Shops paying when it was marked: what the frozen amount was made of. */
  payers: z.number(),
  at: z.string(),
  by: z.string(),
});

const personSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** False for someone who left: they stay in the months they worked. */
  active: z.boolean(),
  /** What the month comes to now. */
  amount_iqd: z.number(),
  payment: paymentSchema.nullable(),
});
export type StaffPayPerson = z.infer<typeof personSchema>;

export const staffPayMonthSchema = z.object({
  month: monthKeySchema,
  this_month: monthKeySchema,
  first_month: monthKeySchema,
  /** False while the month's count of paying shops can still change. */
  final: z.boolean(),
  payers: z.number(),
  people: z.array(personSchema),
});
export type StaffPayMonth = z.infer<typeof staffPayMonthSchema>;

/** A mark in force, as admin_staff_pay_marks holds it. */
export const payMarkRowsSchema = z.array(
  z.object({
    id: z.string(),
    admin_user_id: z.string(),
    person_name: z.string(),
    amount_iqd: z.number(),
    payers: z.number(),
    marked_at: z.string(),
    marked_by_name: z.string(),
  }),
);

export type StaffMember = TeamMember & { id: string; name: string | null };

/**
 * One month: everyone on the team at its end, with their amount and the mark
 * on it. A mark on someone no longer counted in the month still shows, at an
 * amount of 0 now. Null for a month the pay did not exist in, or one the
 * report does not reach.
 */
export function staffPayMonth(
  month: string,
  report: PayingMerchants,
  team: readonly StaffMember[],
  marks: z.infer<typeof payMarkRowsSchema>,
): StaffPayMonth | null {
  const counted = bonusMonths(report, team).find((m) => m.month === month);
  if (!counted) return null;
  const paymentOf = (id: string) => {
    const mark = marks.find((m) => m.admin_user_id === id);
    return mark ? { id: mark.id, amount_iqd: mark.amount_iqd, payers: mark.payers, at: mark.marked_at, by: mark.marked_by_name } : null;
  };
  const people = team
    .filter((p) => onTeamAt(p, month))
    .map((p) => ({ id: p.id, name: p.name ?? "Unnamed", active: p.active, amount_iqd: counted.perPersonIqd, payment: paymentOf(p.id) }));
  const others = marks
    .filter((m) => !people.some((p) => p.id === m.admin_user_id))
    .map((m) => ({ id: m.admin_user_id, name: m.person_name, active: false, amount_iqd: 0, payment: paymentOf(m.admin_user_id) }));
  return {
    month,
    this_month: monthOf(report.at),
    first_month: BONUS_FROM_MONTH,
    final: counted.final,
    payers: counted.payers,
    people: [...people, ...others],
  };
}

/** What a press sends: the amount it showed, so an amount that moved since is refused. */
export const markPaidSchema = z.object({
  person_id: z.string().uuid(),
  month: monthKeySchema,
  amount_iqd: z.number().int().positive(),
});
export type MarkPaid = z.infer<typeof markPaidSchema>;

export const markPaidAnswerSchema = z.object({ duplicate: z.boolean(), amount_iqd: z.number(), at: z.string(), by: z.string() });

/** Where a person's month stands. A mark keeps its amount, so a count that moved later shows as "changed". */
export function payStanding(p: Pick<StaffPayPerson, "amount_iqd" | "payment">): "to_pay" | "paid" | "changed" {
  if (!p.payment) return "to_pay";
  return p.payment.amount_iqd === p.amount_iqd ? "paid" : "changed";
}

/** The months to pick from, this one first, back to the first one with staff pay. */
export function payMonths(thisMonth: string): string[] {
  const months = [thisMonth];
  let [year, month] = thisMonth.split("-").map(Number);
  while (months[months.length - 1] > BONUS_FROM_MONTH) {
    month -= 1;
    if (month === 0) {
      month = 12;
      year -= 1;
    }
    months.push(`${year}-${String(month).padStart(2, "0")}`);
  }
  return months;
}

/** The Baghdad month a page opens on: the one in its address when it has staff pay and is not to come, else this one. */
export function monthAsked(asked: string | null, now: Date = new Date()): string {
  const current = monthOf(now);
  return asked !== null && payMonths(current).includes(asked) ? asked : current;
}

export interface PaySlip {
  base: number;
  perShop: number;
  payers: number;
  total: number;
  /** The Baghdad day it was marked paid, "2026-12-24"; null while it was not. */
  paidOn: string | null;
}

/** What a printed slip adds up. A paid one prints the count and amount as they were at the mark, so printing it later gives the same paper. */
export function paySlip(person: StaffPayPerson, payers: number): PaySlip {
  const { payment } = person;
  return {
    base: BONUS_BASE_IQD,
    perShop: BONUS_PER_PAYER_IQD,
    payers: payment?.payers ?? payers,
    total: payment?.amount_iqd ?? person.amount_iqd,
    paidOn: payment ? dayOf(payment.at) : null,
  };
}
