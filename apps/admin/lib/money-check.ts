import { z } from "zod";
import type { createAdminClient } from "@/lib/admin-supabase";

/**
 * What admin_money_check reports (20261129161651_admin_money_check.sql, with
 * the gift checks of 20261129225951_free_days_gift_rows.sql and the month and
 * total checks of 20261224164546_money_check_months_and_totals.sql), in the words the
 * bell and Sentry use. money-check.test.ts keeps this list and
 * the SQL's kinds the same.
 */
export const MONEY_PROBLEM_WORDS = {
  fee_missing: "Delivered orders with no fee",
  fee_twice: "Orders charged twice",
  fee_not_returned: "Undone deliveries still charged",
  fee_on_free_order: "Free orders charged",
  fee_wrong_amount: "Fees at the wrong price",
  month_unexplained: "Open months nobody paid or gave",
  month_from_lead: "Free months from a converted lead",
  month_wrong_amount: "Months at the wrong price",
  month_twice: "Months charged twice",
  gift_without_step: "Gifts with no staff step",
  gift_wrong_days: "Gifts that do not match their staff step",
  step_without_gift: "Free days with no gift row",
  wallet_sum: "Wallets that do not add up",
  wallet_totals: "Wallet totals that do not match the history",
  message_unpaid: "WhatsApp messages not charged",
  trial_over_cap: "Trial messages past the cap",
  transfer_not_credited: "Approved transfers not credited",
  transfer_rejected_credited: "Refused transfers credited",
  card_not_credited: "Card payments not credited",
  card_credited_unpaid: "Unpaid card payments credited",
} as const;

export type MoneyProblemKind = keyof typeof MONEY_PROBLEM_WORDS;

/** The same problems in Arabic, for the pages that offer it (Payments' Today tab). */
export const MONEY_PROBLEM_WORDS_AR: Readonly<Record<MoneyProblemKind, string>> = {
  fee_missing: "طلبات واصلة بلا أجور",
  fee_twice: "طلبات انسحبت أجورها مرتين",
  fee_not_returned: "توصيلات انلغت وبعدها محسوبة",
  fee_on_free_order: "طلبات مجانية انحسبت",
  fee_wrong_amount: "أجور بسعر غلط",
  month_unexplained: "أشهر مفتوحة محد دفعها أو انطاها",
  month_from_lead: "أشهر مجانية من عميل محتمل تحوّل",
  month_wrong_amount: "أشهر بسعر غلط",
  month_twice: "أشهر انسحبت مرتين",
  gift_without_step: "هدايا بلا خطوة من الموظفين",
  gift_wrong_days: "هدايا ما تطابق خطوة الموظفين",
  step_without_gift: "أيام مجانية بلا سطر هدية",
  wallet_sum: "محافظ حسابها ما يطلع صح",
  wallet_totals: "محافظ مجموعها ما يطابق سجلها",
  message_unpaid: "رسائل واتساب ما انحسبت",
  trial_over_cap: "رسائل تجربة فاتت الحد",
  transfer_not_credited: "تحويلات انقبلت وما انضافت",
  transfer_rejected_credited: "تحويلات انرفضت وانضافت",
  card_not_credited: "دفعات بطاقة ما انضافت",
  card_credited_unpaid: "دفعات بطاقة ما مدفوعة وانضافت",
};

const kindSchema = z.enum(Object.keys(MONEY_PROBLEM_WORDS) as [MoneyProblemKind, ...MoneyProblemKind[]]);

export const moneyIssueSchema = z.object({
  kind: kindSchema,
  tenant_id: z.string(),
  display_id: z.number().nullable(),
  business_name: z.string().nullable(),
  ref: z.string(),
  expected_iqd: z.number().nullable(),
  found_iqd: z.number().nullable(),
  at: z.string().nullable(),
});
export type MoneyIssue = z.infer<typeof moneyIssueSchema>;

const moneyCheckSchema = z.object({ issues: z.array(moneyIssueSchema) });

/**
 * A converted lead's store opens with a 30-day month and no charge
 * (convert_lead_atomic), as the rules stand today. The check names it so the
 * month is not lost, but it is not a fault: as an alarm it would stay red for
 * the whole month, and staff learn to ignore a bell like that.
 */
const NOT_A_FAULT: ReadonlySet<MoneyProblemKind> = new Set(["month_from_lead"]);

/** The issues the bell and Sentry raise. */
export function moneyFaults(issues: readonly MoneyIssue[]): MoneyIssue[] {
  return issues.filter((issue) => !NOT_A_FAULT.has(issue.kind));
}

/** Issues by kind, in MONEY_PROBLEM_WORDS order, each kind's shops once. */
export function moneyFaultsByKind(issues: readonly MoneyIssue[]): { kind: MoneyProblemKind; issues: MoneyIssue[] }[] {
  const faults = moneyFaults(issues);
  return (Object.keys(MONEY_PROBLEM_WORDS) as MoneyProblemKind[])
    .map((kind) => ({ kind, issues: faults.filter((issue) => issue.kind === kind) }))
    .filter((group) => group.issues.length > 0);
}

/**
 * Every customer shop's fees, months, wallet, messages, transfers and card
 * payments recomputed in the database against the ledger. The staff bell
 * reads it with the renewal check (/api/billing-check); the scheduled check
 * (/api/cron/hourly-jobs) sends it to Sentry each hour. A failed read throws.
 */
export async function checkMoney(supabase: ReturnType<typeof createAdminClient>): Promise<MoneyIssue[]> {
  const { data, error } = await supabase.rpc("admin_money_check");
  if (error) throw error;
  return moneyCheckSchema.parse(data).issues;
}
