import { z } from "zod";
import type { createAdminClient } from "@/lib/admin-supabase";

/** What alert_delivery_problems returns (20261224204742_alert_delivery_problems.sql). */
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

export type AlertProblem = { kind: "failed" | "refused" | "unheard" | "no_bell"; title: string; extra: Record<string, unknown> };

const recentOrders = z.array(z.object({ id: z.string(), tenant_id: z.string(), created_at: z.string(), guide_practice: z.boolean().nullable(), deleted_at: z.string().nullable() }));
const bellRows = z.array(z.object({ entity_id: z.string() }));

/** The newest orders looked at: enough to see a dead bell, small enough for one read. */
const BELL_ORDERS = 100;

/**
 * Orders of the last hour (five minutes for the newest to settle) with no
 * line in the shop's bell at all. Every alert starts from that line
 * (log_order_notification), so without it alert_delivery_problems sees
 * nothing wrong either. Practice and trashed orders never get one.
 */
async function ordersWithoutBell(supabase: ReturnType<typeof createAdminClient>, nowMs: number): Promise<Record<string, unknown>> {
  const orders = await supabase
    .from("orders")
    .select("id, tenant_id, created_at, guide_practice, deleted_at")
    .gt("created_at", new Date(nowMs - 65 * 60_000).toISOString())
    .lte("created_at", new Date(nowMs - 5 * 60_000).toISOString())
    .order("created_at", { ascending: false })
    .limit(BELL_ORDERS);
  if (orders.error) throw orders.error;
  const due = recentOrders.parse(orders.data).filter((order) => order.guide_practice !== true && order.deleted_at === null);
  if (due.length === 0) return { count: 0 };
  const lines = await supabase
    .from("notifications")
    .select("entity_id")
    .eq("entity_type", "order")
    .in("type", ["order.created", "order.lead"])
    .in("entity_id", due.map((order) => order.id));
  if (lines.error) throw lines.error;
  const told = new Set(bellRows.parse(lines.data).map((line) => line.entity_id));
  const silent = due.filter((order) => !told.has(order.id));
  return { count: silent.length, tenant_ids: [...new Set(silent.map((order) => order.tenant_id))], oldest_at: silent.at(-1)?.created_at ?? null };
}

/**
 * New-order alerts of the last hour that did not reach a phone or computer,
 * for the scheduled check (/api/cron/hourly-jobs). Four ways it breaks: the
 * order never got its line in the bell, the push service refused the device,
 * the sender refused the database's call, or an order came in and nothing was
 * sent at all. A failed read throws.
 */
export async function checkAlerts(supabase: ReturnType<typeof createAdminClient>, nowMs: number): Promise<AlertProblem[]> {
  const noBell = await ordersWithoutBell(supabase, nowMs);
  const { data, error } = await supabase.rpc("alert_delivery_problems");
  if (error) throw error;
  const { failed, refused, unheard } = problemsSchema.parse(data);
  const problems: AlertProblem[] = [
    { kind: "no_bell", title: "New orders have no line in the shop's bell", extra: noBell },
    { kind: "unheard", title: "New orders rang on no phone or computer", extra: { ...unheard } },
    { kind: "refused", title: "The alert sender refused the database's call", extra: { ...refused } },
    { kind: "failed", title: "Alerts to phones or computers failed", extra: { ...failed } },
  ];
  return problems.filter((problem) => problem.extra.count !== 0);
}
