import { z } from "zod";
import { formatCount, formatIQD } from "@/lib/format";
import type { CommissionConfig } from "@/types/leads";

/*
 * How much a commission rule pays, read from its saved settings. The shapes
 * are the ones the table was filled with (migration 20260410200000).
 */
const PER_ORDER = z.object({ rate_per_order: z.number() });
const PERCENTAGE = z.object({ percentage: z.number() });
const TIERED = z.object({
  tiers: z.array(z.object({ min_orders: z.number(), max_orders: z.number().nullish(), rate: z.number() })).min(1),
});

/** "250 IQD an order", "2.5% of the orders' money", one line for each tier. Null when the settings do not say. */
export function commissionRuleLines(rule: Pick<CommissionConfig, "type" | "config">): string[] | null {
  if (rule.type === "per_order") {
    const read = PER_ORDER.safeParse(rule.config);
    return read.success ? [`${formatIQD(read.data.rate_per_order)} an order`] : null;
  }
  if (rule.type === "percentage") {
    const read = PERCENTAGE.safeParse(rule.config);
    return read.success ? [`${read.data.percentage}% of the orders' money`] : null;
  }
  if (rule.type === "tiered_bonus") {
    const read = TIERED.safeParse(rule.config);
    if (!read.success) return null;
    return read.data.tiers.map(({ min_orders, max_orders, rate }) => {
      const span = max_orders == null ? `From ${formatCount(min_orders)} orders` : `${formatCount(min_orders)} to ${formatCount(max_orders)} orders`;
      return `${span}: ${formatIQD(rate)} an order`;
    });
  }
  return null;
}
