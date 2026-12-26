import { z } from "zod";
import type { createAdminClient } from "@/lib/admin-supabase";
import { RECEIPT_QUESTION_TOPICS } from "@/lib/receipt-question-topics";
import type { ReceiptAsked, TopupQueueRow } from "@/lib/topup-queue";

const askedRowSchema = z.object({
  created_at: z.string(),
  details: z.object({ request_id: z.string(), topic: z.enum(RECEIPT_QUESTION_TOPICS) }),
});

/**
 * The last question staff asked each waiting receipt's shop, by receipt id:
 * the receipt_question rows the question route logs. It only marks the list,
 * so a failed read is logged and marks nothing: the receipts still open.
 */
export async function receiptsAsked(
  supabase: ReturnType<typeof createAdminClient>,
  rows: readonly Pick<TopupQueueRow, "id" | "tenant_id" | "created_at">[],
): Promise<Map<string, ReceiptAsked>> {
  const asked = new Map<string, ReceiptAsked>();
  const oldest = rows.reduce((first, row) => (Date.parse(row.created_at) < Date.parse(first) ? row.created_at : first), rows[0].created_at);
  const { data, error } = await supabase
    .from("admin_activity_logs")
    .select("details, created_at")
    .eq("action", "receipt_question")
    .in("tenant_id", [...new Set(rows.map((row) => row.tenant_id))])
    .gte("created_at", oldest)
    .order("created_at", { ascending: true });
  if (error) {
    console.error("Receipt questions read error:", error);
    return asked;
  }
  for (const row of data ?? []) {
    const parsed = askedRowSchema.safeParse(row);
    if (parsed.success) asked.set(parsed.data.details.request_id, { topic: parsed.data.details.topic, at: parsed.data.created_at });
  }
  return asked;
}
