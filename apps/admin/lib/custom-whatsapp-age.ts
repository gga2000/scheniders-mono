import { z } from "zod";
import type { createAdminClient } from "@/lib/admin-supabase";
import { everyRow } from "@/lib/every-row";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * A shop has paid for each custom WhatsApp message up front, and its sends
 * keep using Fermi's message until staff record Meta's answer. A request
 * waiting longer than this, on us to submit it in Interakt or on Meta to
 * answer, has been forgotten (security week E-05).
 */
export const CUSTOM_WA_WAITING_LIMIT_MS = 3 * DAY_MS;

const openRequestSchema = z.object({
  id: z.string(),
  tenant_id: z.string(),
  status: z.enum(["review", "at_meta"]),
  created_at: z.string(),
  sent_to_meta_at: z.string().nullable(),
});
type OpenRequest = z.infer<typeof openRequestSchema>;

export type WaitingCustomWa = {
  id: string;
  tenant_id: string;
  /** review: waiting on us to submit it; at_meta: waiting on Meta's answer. */
  status: OpenRequest["status"];
  /** Since when it waits: the request, or the day staff submitted it. */
  since: string;
};

/** The open requests past the limit, oldest first. A time that cannot be read counts as past it. */
export function customWaWaitingTooLong(requests: OpenRequest[], nowMs: number): WaitingCustomWa[] {
  return requests
    .map((request) => ({
      id: request.id,
      tenant_id: request.tenant_id,
      status: request.status,
      since: request.status === "at_meta" ? (request.sent_to_meta_at ?? request.created_at) : request.created_at,
    }))
    .filter((request) => {
      const since = Date.parse(request.since);
      return !Number.isFinite(since) || nowMs - since > CUSTOM_WA_WAITING_LIMIT_MS;
    })
    .sort((a, b) => a.since.localeCompare(b.since));
}

/**
 * The paid custom WhatsApp messages left waiting past the limit, for the
 * scheduled check (/api/cron/hourly-jobs). A failed read throws.
 */
export async function checkCustomWhatsappAge(
  supabase: ReturnType<typeof createAdminClient>,
  nowMs: number,
): Promise<WaitingCustomWa[]> {
  const open = await everyRow((from, to) =>
    supabase
      .from("whatsapp_custom_templates")
      .select("id, tenant_id, status, created_at, sent_to_meta_at")
      .in("status", ["review", "at_meta"])
      .order("id", { ascending: true })
      .range(from, to),
  );
  return customWaWaitingTooLong(z.array(openRequestSchema).parse(open), nowMs);
}
