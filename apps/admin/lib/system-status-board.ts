import { z } from "zod";
import { detailSchema, partSchema, stateSchema, signalsSchema } from "@/lib/system-status";

/** One part as the page draws it: newest check, 96 slots of 15 minutes (oldest first, null = not checked), this month's share up. */
export const boardPartSchema = z.object({
  part: partSchema,
  state: stateSchema,
  fact: z.string(),
  checked_at: z.string(),
  detail: z.unknown(),
  month_up_pct: z.number().nullable(),
  slots: z.array(stateSchema.nullable()).length(96),
});

export const incidentSchema = z.object({
  part: partSchema,
  started_at: z.string(),
  ended_at: z.string().nullable(),
  fact: z.string(),
});

/** system_status_board: what the page draws, in one read. */
export const boardSchema = z.object({
  checked_at: z.string().nullable(),
  parts: z.array(boardPartSchema),
  month_up_pct: z.number().nullable(),
  incidents: z.array(incidentSchema),
  off: z.array(z.object({ part: partSchema, off_since: z.string(), note: z.string() })),
});

/** GET /api/system-status: the board, and the orders numbers for the dark band. */
export const statusAnswerSchema = z.object({
  board: boardSchema,
  orders: signalsSchema.shape.orders,
  now: z.string(),
});
export type StatusAnswer = z.infer<typeof statusAnswerSchema>;
export type BoardPart = z.infer<typeof boardPartSchema>;
export type Incident = z.infer<typeof incidentSchema>;

/** A part's detail, read safely: an older row that no longer parses shows its stored English fact instead. */
export function readDetail(detail: unknown) {
  const parsed = detailSchema.safeParse(detail);
  return parsed.success ? parsed.data : null;
}
