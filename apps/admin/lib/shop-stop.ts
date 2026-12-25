import { z } from "zod";
import { dayOf } from "@/lib/baghdad-day";
import { formatCount, formatDateKey, formatDay } from "@/lib/format";
import type { ConsoleLang } from "@/lib/console-lang";

/*
 * The one day a shop stops (Ali, 24 Dec 2026). "Wallet lasts" counted only
 * order fees and left out the plan charge that really locks a shop.
 *
 * What stops a shop, from the billing functions in the database:
 *   - the trial's end, or a month's renewal, that the wallet cannot pay
 *     (tenant_billing_lock, renew_subscription_core);
 *   - the same day with renewal switched off, whatever the wallet holds;
 *   - a trial's end during a staff pause, whatever the wallet holds: no month
 *     is charged while the shop is paused, and the lock still comes. A paying
 *     shop paused over its renewal is charged once the pause lifts.
 * Order and WhatsApp fees never lock a shop: they are taken even below zero.
 * They only leave less for the plan charge, so a shop stops on its renewal
 * day or not at all. They are not taken during a trial.
 *
 * Every page that names the day reads it from here: the Subscription cards and
 * rows, the shop window and the WhatsApp messages that ask for money.
 */

/** What the database gives per shop (admin_shop_stop_facts, 20261224201054). */
export const shopStopFactsSchema = z.object({
  tenant_id: z.string(),
  /** Under a staff pause, what the shop was before it (tenant_effective_status). */
  status: z.string(),
  paused: z.boolean(),
  /** When the pause lifts by itself; null when staff must lift it. */
  paused_until: z.string().nullable(),
  /** False for our own shops, the demo and prospects: never charged, never locked. */
  billed: z.boolean(),
  locked: z.boolean(),
  trial_ends_at: z.string().nullable(),
  subscription_status: z.string().nullable(),
  period_end: z.string().nullable(),
  auto_renew: z.boolean().nullable(),
  wallet_iqd: z.number(),
  /** What the next renewal takes: the plan with its add-ons, at that day's price. */
  charge_iqd: z.number(),
  /** Order and WhatsApp fees a day, at the pace the shop window shows; null while it is too early to know. */
  daily_fees_iqd: z.number().nullable(),
});
export type ShopStopFacts = z.infer<typeof shopStopFactsSchema>;

/** The wallet's way to the next plan charge, as the shop window writes it out. */
export interface NextCharge {
  /** The Baghdad day of the charge, "2026-12-27"; today when it is due and waits for the renewal run. */
  day: string;
  daysUntil: number;
  onTrial: boolean;
  walletNow: number;
  /** Order fees from today until that day, at the shop's pace. */
  feesUntil: number;
  /** Null while the pace is not known: the fees are then not counted, and the window says so. */
  dailyFees: number | null;
  charge: number;
}

export type ShopStop =
  /** The shop stops on `day`. `short` is what must be added before it; 0 when renewal is off or the shop is paused, and money alone does not help. */
  | (NextCharge & { kind: "stops"; reason: "short" | "renewal_off" | "paused"; short: number })
  /** The wallet pays the next charge. What comes after it is not known, so no later day is promised. */
  | (NextCharge & { kind: "covers"; left: number })
  /** No day to name: locked already, on hold, paying but paused with no end, left, never billed, or with no charge on the calendar. */
  | { kind: "none" };

const DAY_MS = 86_400_000;
const RUNNING: ReadonlySet<string> = new Set(["active", "trialing"]);

/** Whether the shop is still paused at that time; a pause with no end is. */
function pausedAt(facts: ShopStopFacts, at: string | null): boolean {
  return facts.paused && at !== null && (facts.paused_until === null || Date.parse(facts.paused_until) > Date.parse(at));
}

/** When the next charge falls, or null when nothing is charged to the shop. */
function chargeAt(facts: ShopStopFacts): string | null {
  // "suspended" and "cancelled" are never charged.
  if (!facts.billed || facts.locked) return null;
  if (facts.status === "trial") return facts.trial_ends_at;
  if (facts.status !== "active" || facts.subscription_status === null || !RUNNING.has(facts.subscription_status)) return null;
  // A pause holds a paying shop's charge, and its lock with it, until it lifts.
  return pausedAt(facts, facts.period_end) ? facts.paused_until : facts.period_end;
}

/** The day the shop stops and why, or that its wallet covers the next plan charge. */
export function shopStop(facts: ShopStopFacts, now: Date = new Date()): ShopStop {
  const at = chargeAt(facts);
  if (at === null) return { kind: "none" };
  const today = dayOf(now);
  const due = dayOf(at);
  const day = due < today ? today : due;
  const daysUntil = Math.round((Date.parse(day) - Date.parse(today)) / DAY_MS);
  const onTrial = facts.status === "trial";
  const dailyFees = onTrial ? 0 : facts.daily_fees_iqd;
  const feesUntil = Math.round((dailyFees ?? 0) * daysUntil);
  const next: NextCharge = { day, daysUntil, onTrial, walletNow: facts.wallet_iqd, feesUntil, dailyFees, charge: facts.charge_iqd };
  if (facts.auto_renew === false) return { ...next, kind: "stops", reason: "renewal_off", short: 0 };
  if (onTrial && pausedAt(facts, at)) return { ...next, kind: "stops", reason: "paused", short: 0 };
  const left = facts.wallet_iqd - feesUntil - facts.charge_iqd;
  // A month that costs nothing is renewed whatever the wallet holds.
  return left >= 0 || facts.charge_iqd <= 0
    ? { ...next, kind: "covers", left: Math.max(0, Math.floor(left)) }
    : { ...next, kind: "stops", reason: "short", short: Math.ceil(-left) };
}

export type StopTone = "red" | "amber" | "plain";

/** Red within 3 days, amber within 7, plain further away: a trial with weeks to go is no alarm. */
export function stopTone(stop: ShopStop): StopTone {
  if (stop.kind !== "stops" || stop.daysUntil > 7) return "plain";
  return stop.daysUntil <= 3 ? "red" : "amber";
}

/**
 * "Sun 27 Dec": the day as every page writes it, with its year only when it is
 * two months away or more. Arabic leaves the weekday out: with the long month
 * names it did not fit the card, and the day itself was cut.
 */
export function stopDay(stop: NextCharge, lang: ConsoleLang = "en"): string {
  const withYear = stop.daysUntil >= 60;
  if (lang === "ar") return formatDateKey(stop.day, withYear, "ar");
  // Midday in Baghdad, so the day reads the same whatever the clock.
  const at = new Date(`${stop.day}T12:00:00+03:00`);
  return withYear ? `${formatDay(at, at)} ${stop.day.slice(0, 4)}` : formatDay(at, at);
}

/** "Stops Sun 27 Dec" and "Short 5,200", or "Covers next charge"; null when there is no day to name. */
export function stopWords(stop: ShopStop, lang: ConsoleLang = "en"): { text: string; under: string | null } | null {
  const ar = lang === "ar";
  if (stop.kind === "none") return null;
  if (stop.kind === "covers") return { text: ar ? "تغطي السحب الجاي" : "Covers next charge", under: null };
  const day = stop.daysUntil === 0 ? (ar ? "اليوم" : "today") : stopDay(stop, lang);
  const why =
    stop.reason === "renewal_off"
      ? ar ? "التجديد مطفي" : "Renewal is off"
      : stop.reason === "paused"
        ? ar ? "متوقف مؤقتاً، ما ينسحب" : "Paused, not charged"
      : ar ? `ناقص ${formatCount(stop.short)}` : `Short ${formatCount(stop.short)}`;
  return { text: ar ? `يوكف ${day}` : `Stops ${day}`, under: why };
}
