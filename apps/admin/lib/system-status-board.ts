import { z } from "zod";
import type { SlotState } from "@/components/shared/kit/slot-strip";
import type { ConsoleLang } from "@/lib/console-lang";
import { formatTime } from "@/lib/format";
import { gatesSchema } from "@/lib/build-gates";
import { detailSchema, PARTS, partSchema, stateSchema, signalsSchema, type Part, type PartState } from "@/lib/system-status";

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

/** GET /api/system-status: the board, the orders numbers for the dark band, and what the waiting ideas wait for. */
export const statusAnswerSchema = z.object({
  board: boardSchema,
  orders: signalsSchema.shape.orders,
  /** null: the counts could not be read; the status itself still shows. */
  gates: gatesSchema.nullable(),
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

// ---------------------------------------------------------------------------
// What the page reads off the board
// ---------------------------------------------------------------------------

/** A check older than this means the 5-minute job itself stopped: the page says so before anything else. */
export const CHECK_STALE_MIN = 15;

const SLOT_MS = 15 * 60_000;

/** How a stored state draws in a strip: a slot with no check is "none". */
export function slotState(state: PartState | null): SlotState {
  if (state === null || state === "unknown") return "none";
  return state;
}

/**
 * Each of the 96 slots' time, oldest first, as the board bins them: the last
 * slot is the quarter hour now running. "10:15 to 10:30", Baghdad time.
 */
export function slotLabels(nowMs: number, lang: ConsoleLang): string[] {
  const current = Math.floor(nowMs / SLOT_MS) * SLOT_MS;
  const to = lang === "ar" ? " إلى " : " to ";
  return Array.from({ length: 96 }, (_, i) => {
    const start = current - (95 - i) * SLOT_MS;
    return `${formatTime(start)}${to}${formatTime(start + SLOT_MS)}`;
  });
}

/** Every part in the page's order, with its newest check, or null before its first check. */
export function partsInOrder(board: z.infer<typeof boardSchema>): Array<{ part: Part; row: BoardPart | null }> {
  return PARTS.map((part) => ({ part, row: board.parts.find((p) => p.part === part) ?? null }));
}

export interface BoardLead {
  /** No check has run yet. */
  never: boolean;
  /** The newest check is older than CHECK_STALE_MIN: the job stopped. */
  stale: boolean;
  down: BoardPart[];
  warn: BoardPart[];
}

/** The one answer on top: what is not working, what needs a look, and whether the checks themselves still run. */
export function boardLead(board: z.infer<typeof boardSchema>, nowMs: number): BoardLead {
  const checked = board.checked_at === null ? null : Date.parse(board.checked_at);
  return {
    never: checked === null,
    stale: checked !== null && nowMs - checked > CHECK_STALE_MIN * 60_000,
    down: board.parts.filter((p) => p.state === "down"),
    warn: board.parts.filter((p) => p.state === "warn"),
  };
}

/** When a red stretch started, for the part that is red now. */
export function openSince(board: z.infer<typeof boardSchema>, part: Part): string | null {
  return board.incidents.find((i) => i.part === part && i.ended_at === null)?.started_at ?? null;
}

/** An Iraqi count: "دقيقة", "دقيقتين", "3 دقايق", "11 دقيقة". */
function arCount(n: number, [one, two, few, many]: readonly [string, string, string, string]): string {
  if (n === 1) return one;
  if (n === 2) return two;
  return n <= 10 ? `${n} ${few}` : `${n} ${many}`;
}
const AR_MINUTES = ["دقيقة", "دقيقتين", "دقايق", "دقيقة"] as const;
const AR_HOURS = ["ساعة", "ساعتين", "ساعات", "ساعة"] as const;
const AR_DAYS = ["يوم", "يومين", "أيام", "يوم"] as const;

/** "25 min", "3 h 10 min", "1 day 3 h": how long a red stretch lasted. */
export function lastedWords(fromMs: number, toMs: number, lang: ConsoleLang): string {
  const minutes = Math.max(1, Math.round((toMs - fromMs) / 60_000));
  const ar = lang === "ar";
  if (minutes < 60) return ar ? arCount(minutes, AR_MINUTES) : `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    const rest = minutes % 60;
    if (ar) return rest === 0 ? arCount(hours, AR_HOURS) : `${arCount(hours, AR_HOURS)} و${arCount(rest, AR_MINUTES)}`;
    return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
  }
  const days = Math.floor(hours / 24);
  const restHours = hours % 24;
  if (ar) return restHours === 0 ? arCount(days, AR_DAYS) : `${arCount(days, AR_DAYS)} و${arCount(restHours, AR_HOURS)}`;
  const dayWord = days === 1 ? "day" : "days";
  return restHours === 0 ? `${days} ${dayWord}` : `${days} ${dayWord} ${restHours} h`;
}
