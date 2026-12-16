import { z } from "zod";

/**
 * A month of trials (admin app package 2, idea 2) and why shops left (idea
 * 3). Counted in the database (admin_trial_numbers, 20261216020000): a shop
 * counts as paid once it has one paid plan month, lost when it did not pay
 * and its trial ended or staff wrote why it left. The demo store, prospect
 * stores and the house plan are never counted.
 */

export const EXIT_REASONS = ["no_orders", "price", "too_hard", "rival", "not_real", "no_answer", "other"] as const;
export type ExitReason = (typeof EXIT_REASONS)[number];

export const EXIT_REASON_LABEL: Record<ExitReason, { en: string; ar: string }> = {
  no_orders: { en: "No orders came", ar: "ما إجته طلبات" },
  price: { en: "Price", ar: "السعر" },
  too_hard: { en: "Too hard to set up", ar: "صعب يرتبه" },
  rival: { en: "Went to a rival", ar: "راح لمنافس" },
  not_real: { en: "Not a real shop", ar: "مو متجر حقيقي" },
  no_answer: { en: "No answer", ar: "ما يجاوب" },
  other: { en: "Other", ar: "غير شي" },
};

export const exitReasonSchema = z.enum(EXIT_REASONS);

/** What staff send to save a reason. "Other" says what it was. */
export const exitReasonInputSchema = z
  .object({
    tenant_id: z.string().uuid(),
    reason: exitReasonSchema,
    note: z.string().trim().max(500).optional().default(""),
  })
  .refine((v) => v.reason !== "other" || v.note.length > 0, {
    message: "Write what the other reason was.",
    path: ["note"],
  });

const countSchema = z.number().int().nonnegative();

export const trialNumbersSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/),
  started: countSchema,
  paid: countSchema,
  lost: countSchema,
  lost_no_order: countSchema,
  running: countSchema,
  ending_in_3_days: countSchema,
  weeks: z.array(z.object({ week_start: z.string(), started: countSchema, paid: countSchema })),
  reasons: z.record(z.string(), countSchema),
  needs_reason: z.array(
    z.object({
      tenant_id: z.string(),
      display_id: z.number().int(),
      name: z.string().nullable(),
      trial_ended_at: z.string(),
      orders: countSchema,
    }),
  ),
});
export type TrialNumbers = z.infer<typeof trialNumbersSchema>;

/** Under this many finished trials (paid + lost) a share says nothing yet. */
export const MIN_FINISHED_FOR_SHARE = 10;

/** The share of finished trials that paid, as a whole percent, or null while there are too few. */
export function paidShare(n: Pick<TrialNumbers, "paid" | "lost">): number | null {
  const finished = n.paid + n.lost;
  if (finished < MIN_FINISHED_FOR_SHARE) return null;
  return Math.round((n.paid / finished) * 100);
}

/** The reasons with a count, biggest first, for the bar chart. */
export function reasonBars(reasons: TrialNumbers["reasons"]): { reason: ExitReason; count: number }[] {
  return EXIT_REASONS.map((reason) => ({ reason, count: reasons[reason] ?? 0 }))
    .filter((r) => r.count > 0)
    .sort((a, b) => b.count - a.count || EXIT_REASONS.indexOf(a.reason) - EXIT_REASONS.indexOf(b.reason));
}
