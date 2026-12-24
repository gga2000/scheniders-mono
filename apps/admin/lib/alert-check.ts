import { z } from "zod";
import type { createAdminClient } from "@/lib/admin-supabase";

/** What alert_delivery_problems returns (20261224191500_alert_delivery_problems.sql). */
const problemsSchema = z.object({
  failed: z.object({ count: z.number().int(), tenant_ids: z.array(z.string()), sample: z.string().nullable() }),
  refused: z.object({ count: z.number().int(), sample: z.string().nullable() }),
  unheard: z.object({
    count: z.number().int(),
    tenant_ids: z.array(z.string()),
    channels: z.array(z.string()),
    oldest_at: z.string().nullable(),
  }),
});

export type AlertProblem = { kind: "failed" | "refused" | "unheard"; title: string; extra: Record<string, unknown> };

/**
 * New-order alerts of the last hour that did not reach a phone or computer,
 * for the scheduled check (/api/cron/hourly-jobs). Three ways it breaks: the
 * push service refused the device, the sender refused the database's call, or
 * an order came in and nothing was sent at all. A failed read throws.
 */
export async function checkAlerts(supabase: ReturnType<typeof createAdminClient>): Promise<AlertProblem[]> {
  const { data, error } = await supabase.rpc("alert_delivery_problems");
  if (error) throw error;
  const { failed, refused, unheard } = problemsSchema.parse(data);
  const problems: AlertProblem[] = [
    { kind: "unheard", title: "New orders rang on no phone or computer", extra: { ...unheard } },
    { kind: "refused", title: "The alert sender refused the database's call", extra: { ...refused } },
    { kind: "failed", title: "Alerts to phones or computers failed", extra: { ...failed } },
  ];
  return problems.filter((problem) => problem.extra.count !== 0);
}
