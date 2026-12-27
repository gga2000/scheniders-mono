import { z } from "zod";

/*
 * The shop window's four facts (admin app package 3, idea 8): how long the
 * wallet lasts at the shop's own pace, when the owner was last seen, a
 * receipt waiting and an open support chat. One database call,
 * admin_shop_window_facts (migration 20261216030000), answers all four; the
 * route adds the staff steps that only last minutes (a call this person may
 * still change, money that may still be taken back).
 */

export const WALLET_STATES = ["no_wallet", "too_early", "no_fees", "ok"] as const;
export type WalletState = (typeof WALLET_STATES)[number];

const iso = z.string().min(1);

export const WindowFactsDbSchema = z.object({
  wallet: z.object({
    balance_iqd: z.number(),
    fees_14d_iqd: z.number(),
    fee_days: z.number().int(),
    first_fee_at: iso.nullable(),
    daily_iqd: z.number().nullable(),
    state: z.enum(WALLET_STATES),
    days_left: z.number().int().nullable(),
    /** Fees per Baghdad day, 14 days, oldest first. */
    by_day: z.array(z.number()),
  }),
  owner: z.object({
    user_id: z.string().uuid().nullable(),
    email: z.string().nullable(),
    last_seen_at: iso.nullable(),
    /** The last 7 Baghdad days, oldest first: was the owner (or the team) seen that day. */
    active_days: z.array(z.boolean()),
    /** Other shops this login opens. */
    other_shops: z.array(z.object({ id: z.string().uuid(), code: z.union([z.string(), z.number()]).transform(String), name: z.string() })),
  }),
  receipt: z.object({ waiting: z.number().int(), id: z.string().uuid(), amount_iqd: z.number(), sent_at: iso }).nullable(),
  chat: z
    .object({
      open: z.number().int(),
      id: z.string().uuid(),
      waiting_since: iso.nullable(),
      last_from: z.string().nullable(),
      preview: z.string().nullable(),
    })
    .nullable(),
  /** A call staff promised the shop. */
  call_back: z.object({ task_id: z.string().uuid(), due_at: iso }).nullable(),
  /** The shop turned its renewal off and nobody has talked to it yet; the topic is its reason. */
  renewal_call: z.object({ due_at: iso, topic: z.string() }).nullable(),
});
export type WindowFactsDb = z.infer<typeof WindowFactsDbSchema>;

/** A call the reader logged on this shop in the last 10 minutes: they may still change it. */
export const MyRecentCallSchema = z.object({
  id: z.string().uuid(),
  outcome: z.enum(["done", "no_answer", "later"]),
  note: z.string(),
  created_at: iso,
  call_back_at: iso.nullable(),
});
export type MyRecentCall = z.infer<typeof MyRecentCallSchema>;

/** Money added by hand in the last 30 minutes, not yet taken back. */
export const TakeBackSchema = z.object({
  tx_id: z.string().uuid(),
  amount_iqd: z.number(),
  at: iso,
  by: z.string().nullable(),
});
export type TakeBack = z.infer<typeof TakeBackSchema>;

export const WindowFactsSchema = WindowFactsDbSchema.extend({
  my_recent_call: MyRecentCallSchema.nullable(),
  take_back: TakeBackSchema.nullable(),
});
export type WindowFacts = z.infer<typeof WindowFactsSchema>;

/** Minutes a staff member may still change their own call. */
export const CALL_EDIT_MINUTES = 10;
/** Minutes money added by hand may still be taken back. */
export const TAKE_BACK_MINUTES = 30;

export type FactTone = "grey" | "amber" | "red";

/**
 * The wallet tile's colour: grey while the money lasts a week or more, amber
 * under a week, red under three days. Colour only where staff should act.
 */
export function walletTone(wallet: WindowFactsDb["wallet"]): FactTone {
  if (wallet.state !== "ok" || wallet.days_left === null) return "grey";
  if (wallet.days_left < 3) return "red";
  if (wallet.days_left < 7) return "amber";
  return "grey";
}

/** The owner tile's colour: amber after a week unseen, else grey. */
export function ownerTone(lastSeenAt: string | null, now: Date): FactTone {
  if (!lastSeenAt) return "amber";
  return now.getTime() - Date.parse(lastSeenAt) >= 7 * 86_400_000 ? "amber" : "grey";
}

/** A receipt or a merchant's message waits on us: amber, red after an hour. */
export function waitTone(since: string | null, now: Date): FactTone {
  if (!since) return "amber";
  return now.getTime() - Date.parse(since) >= 3_600_000 ? "red" : "amber";
}

/** Whole minutes left of a window that opened at `at` and lasts `minutes`; 0 once shut. */
export function minutesLeft(at: string, minutes: number, now: Date): number {
  const left = Date.parse(at) + minutes * 60_000 - now.getTime();
  return left <= 0 ? 0 : Math.ceil(left / 60_000);
}

/** How many of the last 7 days the owner was seen. */
export function seenDays(activeDays: readonly boolean[]): number {
  return activeDays.filter(Boolean).length;
}

/** Baghdad has no summer time: always UTC+3. */
const BAGHDAD_OFFSET_MS = 3 * 3_600_000;

/** A Baghdad wall time from a date-and-time box ("2026-12-17T10:00") as an instant; null when not a time. */
export function baghdadInputToIso(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const at = Date.parse(`${value}:00+03:00`);
  return Number.isNaN(at) ? null : new Date(at).toISOString();
}

/** An instant as a date-and-time box's Baghdad wall time, "2026-12-17T10:00". */
export function isoToBaghdadInput(at: Date): string {
  return new Date(at.getTime() + BAGHDAD_OFFSET_MS).toISOString().slice(0, 16);
}

const HALF_HOURS = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 === 0 ? "00" : "30"}`);

/** The times to pick from, every half hour on the 24-hour clock; a time between two of them keeps its place on the list. */
export const halfHours = (picked: string): string[] => (picked === "" || HALF_HOURS.includes(picked) ? HALF_HOURS : [...HALF_HOURS, picked].sort());

/** Baghdad's 10:00 on the day `days` after today, as an instant. */
function baghdadMorning(now: Date, days: number): Date {
  const wall = new Date(now.getTime() + BAGHDAD_OFFSET_MS);
  const morning = Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate() + days, 10) - BAGHDAD_OFFSET_MS;
  return new Date(morning);
}

export type CallBackPick = "hour" | "tomorrow" | "two_days";

/** The quick picks for "call later": in an hour (to the next quarter), tomorrow 10:00, in two days 10:00. */
export function callBackPicks(now: Date): Record<CallBackPick, Date> {
  const quarter = 15 * 60_000;
  return {
    hour: new Date(Math.ceil((now.getTime() + 3_600_000) / quarter) * quarter),
    tomorrow: baghdadMorning(now, 1),
    two_days: baghdadMorning(now, 2),
  };
}
