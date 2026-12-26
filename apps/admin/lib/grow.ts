import { z } from "zod";
import { addDays, dayOf } from "./baghdad-day";

/**
 * «Grow» (build plan package 6, ideas 15, 21 and 22): the paying-shops goal,
 * group messages to shop owners, and where shops come from. The page reads
 * admin_grow_board (20261216060300_grow_tools.sql, shop steps from
 * 20261216060400); the goal lives in admin_settings under GOAL_KEY.
 */

export const GOAL_KEY = "paying_goal";

export const goalSchema = z.object({
  /** Paying shops wanted. */
  target: z.number().int().min(1).max(100_000),
  /** The Baghdad day to reach it by, as 2027-02-01. */
  by: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** Hidden from the Dashboard (Settings switch). The Grow page still shows it. */
  hidden: z.boolean().default(false),
});
export type Goal = z.infer<typeof goalSchema>;

/** A goal read from admin_settings; anything else there reads as no goal. */
export function readGoal(value: unknown): Goal | null {
  const parsed = goalSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export const goalAnswerSchema = z.object({
  goal: goalSchema.nullable(),
  paying_now: z.number().int(),
  paying_4w_ago: z.number().int(),
});
export type GoalAnswer = z.infer<typeof goalAnswerSchema>;

const growShopSchema = z.object({
  tenant_id: z.string(),
  display_id: z.number().int(),
  name: z.string().nullable(),
  status: z.string(),
  plan: z.string(),
  trial_ends_at: z.string().nullable(),
  created_at: z.string(),
  paying: z.boolean(),
  has_owner: z.boolean(),
  orders: z.number().int(),
  published: z.boolean(),
});
export type GrowShop = z.infer<typeof growShopSchema>;

export const DOORS = ["ad", "link", "direct", "staff", "unknown"] as const;
export type Door = (typeof DOORS)[number];

const doorSchema = z.object({
  door: z.enum(DOORS),
  shops: z.number().int(),
  paid: z.number().int(),
  orders: z.number().int(),
  details: z.array(z.object({ detail: z.string(), shops: z.number().int() })),
});
export type DoorRow = z.infer<typeof doorSchema>;

const sentMessageSchema = z.object({
  id: z.number().int(),
  body: z.string(),
  group_label: z.string(),
  shops: z.number().int(),
  tested_at: z.string(),
  sent_at: z.string().nullable(),
  by: z.string().nullable(),
  reached: z.number().int().nullable(),
  opened: z.number().int(),
});
export type SentMessage = z.infer<typeof sentMessageSchema>;

export const growBoardSchema = z.object({
  read_at: z.string(),
  next_send_at: z.string(),
  paying_now: z.number().int(),
  paying_4w_ago: z.number().int(),
  shops: z.array(growShopSchema),
  doors: z.array(doorSchema),
  messages: z.array(sentMessageSchema),
  goal: goalSchema.nullable(),
});
export type GrowBoard = z.infer<typeof growBoardSchema>;

export const testAnswerSchema = z.union([
  z.object({
    success: z.literal(true),
    id: z.number().int(),
    shops: z.number().int(),
    owners: z.number().int(),
    test_shop: z.object({ tenant_id: z.string(), name: z.string().nullable() }),
  }),
  z.object({ success: z.literal(false), error: z.string(), detail: z.string().nullable().optional() }),
]);
export type TestAnswer = z.infer<typeof testAnswerSchema>;

export const sendAnswerSchema = z.union([
  z.object({
    success: z.literal(true),
    id: z.number().int(),
    reached: z.number().int(),
    skipped: z.number().int(),
    sent_at: z.string(),
  }),
  z.object({ success: z.literal(false), error: z.string(), detail: z.string().nullable().optional() }),
]);
export type SendAnswer = z.infer<typeof sendAnswerSchema>;

/** The refusals the message functions raise; anything else is a real failure. */
export const MESSAGE_REFUSALS = [
  "not_super_admin",
  "body_length",
  "group_required",
  "no_shops",
  "too_many_shops",
  "shop_not_open",
  "no_own_shop",
  "not_found",
  "already_sent",
  "not_your_test",
  "test_too_old",
  "one_a_day",
] as const;

export const MESSAGE_MAX = 300;

type T = (en: string, ar: string) => string;

/** A refusal in words, in Iraqi Arabic or English. */
export function messageRefusalWords(error: string, detail: string | null | undefined, t: T, whenWords?: (iso: string) => string): string {
  switch (error) {
    case "not_super_admin":
      return t("Only Ali sends messages to shops.", "بس علي يرسل رسائل للمتاجر.");
    case "body_length":
      return t(`Write 1 to ${MESSAGE_MAX} letters.`, `اكتب من 1 لـ ${MESSAGE_MAX} حرف.`);
    case "group_required":
      return t("Pick who gets it.", "اختار منو يوصله.");
    case "no_shops":
      return t("This group has no shops.", "هالمجموعة ما بيها متاجر.");
    case "too_many_shops":
      return t("Up to 1,000 shops at once.", "لحد 1,000 متجر بالمرة.");
    case "shop_not_open":
      return t(`${detail ?? "Some"} of these shops are no longer open. Pick the group again.`, `${detail ?? "كم"} متجر من هذني ما بقى مفتوح. اختار المجموعة من جديد.`);
    case "no_own_shop":
      return t("Your login has no shop of its own to get the test.", "حسابك ما عنده متجر خاص بيه حتى توصله التجربة.");
    case "not_found":
      return t("That message is gone. Send it to your phone again.", "هالرسالة ما موجودة. دزها لتلفونك من جديد.");
    case "already_sent":
      return t("This message already went out.", "هالرسالة طلعت من قبل.");
    case "not_your_test":
      return t("Send it to your own phone first.", "دزها لتلفونك أول.");
    case "test_too_old":
      return t("The test is over 2 hours old. Send it to your phone again.", "التجربة صار إلها أكثر من ساعتين. دزها لتلفونك من جديد.");
    case "one_a_day": {
      const when = detail && whenWords ? whenWords(detail) : null;
      return when
        ? t(`One message a day. The next can go ${when}.`, `رسالة وحدة باليوم. الجاية تكدر تطلع ${when}.`)
        : t("One message a day. Try again tomorrow.", "رسالة وحدة باليوم. جرب باجر.");
    }
    default:
      return t("Something went wrong. Try again.", "صار خلل. جرب مرة ثانية.");
  }
}

// ---------------------------------------------------------------------------
// Groups
// ---------------------------------------------------------------------------

export const GROUP_KEYS = ["trial", "trial_ending", "no_order", "no_store", "not_paying", "paying", "all", "picked"] as const;
export type GroupKey = (typeof GROUP_KEYS)[number];

/** Trials ending within this many days count as "ending". */
export const ENDING_DAYS = 3;

export function groupName(key: GroupKey, t: T): string {
  switch (key) {
    case "trial":
      return t("On trial", "بالتجربة");
    case "trial_ending":
      return t("Trial ends in 3 days", "تجربتهم تخلص خلال 3 أيام");
    case "no_order":
      return t("Stuck: no order yet", "واكفين: ولا طلب بعد");
    case "no_store":
      return t("Stuck: store never published", "واكفين: المتجر ما انشر");
    case "not_paying":
      return t("Not paying yet", "بعدهم ما يدفعون");
    case "paying":
      return t("Paying", "يدفعون");
    case "all":
      return t("Every open shop", "كل المتاجر المفتوحة");
    case "picked":
      return t("Picked by hand", "مختارين باليد");
  }
}

/** The shops in a group. "picked" is the hand-picked list itself. */
export function groupShops(key: GroupKey, shops: readonly GrowShop[], nowMs: number, picked: ReadonlySet<string>): GrowShop[] {
  const endLimit = nowMs + ENDING_DAYS * 86_400_000;
  switch (key) {
    case "trial":
      return shops.filter((s) => s.status === "trial");
    case "trial_ending":
      return shops.filter(
        (s) => s.status === "trial" && s.trial_ends_at !== null && Date.parse(s.trial_ends_at) <= endLimit && Date.parse(s.trial_ends_at) > nowMs,
      );
    case "no_order":
      return shops.filter((s) => s.orders === 0);
    case "no_store":
      return shops.filter((s) => !s.published);
    case "not_paying":
      return shops.filter((s) => !s.paying);
    case "paying":
      return shops.filter((s) => s.paying);
    case "all":
      return [...shops];
    case "picked":
      return shops.filter((s) => picked.has(s.tenant_id));
  }
}

// ---------------------------------------------------------------------------
// Goal
// ---------------------------------------------------------------------------

export interface GoalMath {
  now: number;
  target: number;
  /** Whole Baghdad days from today to the goal day; 0 on the day, negative after. */
  daysLeft: number;
  /** Shops still to win. */
  left: number;
  /** Shops a week needed from now, rounded up; 0 when reached. */
  needPerWeek: number;
  /** Shops won a week over the last four weeks (can be negative). */
  pacePerWeek: number;
  /** Fraction of the target reached, 0 to 1. */
  share: number;
  state: "reached" | "on_pace" | "behind" | "past";
}

export function goalMath(goal: Goal, payingNow: number, paying4wAgo: number, nowMs: number): GoalMath {
  const today = dayOf(nowMs);
  const daysLeft = Math.round((Date.parse(`${goal.by}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  const left = Math.max(0, goal.target - payingNow);
  const weeks = Math.max(daysLeft, 1) / 7;
  const needPerWeek = left === 0 ? 0 : Math.ceil(left / weeks);
  const pacePerWeek = (payingNow - paying4wAgo) / 4;
  const share = Math.min(1, Math.max(0, payingNow / goal.target));
  const state: GoalMath["state"] =
    left === 0 ? "reached" : daysLeft < 0 ? "past" : pacePerWeek >= left / weeks ? "on_pace" : "behind";
  return { now: payingNow, target: goal.target, daysLeft, left, needPerWeek, pacePerWeek, share, state };
}

/** A sensible first goal: double today's payers (at least 10) by the first of the month after next. */
export function suggestGoal(payingNow: number, nowMs: number): Goal {
  const today = dayOf(nowMs);
  const [y, m] = today.split("-").map(Number);
  const month = m + 2 > 12 ? m + 2 - 12 : m + 2;
  const year = m + 2 > 12 ? y + 1 : y;
  return { target: Math.max(10, payingNow * 2), by: `${year}-${String(month).padStart(2, "0")}-01`, hidden: false };
}

/** The last day a goal may be set for: two years out. */
export function latestGoalDay(nowMs: number): string {
  return addDays(dayOf(nowMs), 730);
}

// ---------------------------------------------------------------------------
// Doors
// ---------------------------------------------------------------------------

export function doorName(door: Door, t: T): string {
  switch (door) {
    case "ad":
      return t("Ads", "الإعلانات");
    case "link":
      return t("Shared link", "رابط مشارك");
    case "direct":
      return t("Came straight", "جو مباشرة");
    case "staff":
      return t("Our team", "فريقنا");
    case "unknown":
      return t("Unknown (older shops)", "ما معروف (متاجر قديمة)");
  }
}

/** A door needs this many shops before the insight line trusts its paid share. */
export const INSIGHT_MIN_SHOPS = 3;

/** The one line under the bars: the known door that turns most shops into payers. */
export function doorInsight(doors: readonly DoorRow[], t: T): string | null {
  const known = doors.filter((d) => d.door !== "unknown" && d.shops > 0);
  if (known.length === 0) {
    return doors.some((d) => d.shops > 0)
      ? t("Every shop so far signed up before the door was kept. New signups fill this in.", "كل المتاجر لحد هسه سجلت قبل ما نحفظ الباب. التسجيلات الجديدة تملي هالمكان.")
      : null;
  }
  // A door with one or two shops says little: 2 of 2 is not better than 5 of 9.
  const sure = known.filter((d) => d.shops >= INSIGHT_MIN_SHOPS);
  const pool = sure.length > 0 ? sure : known;
  const best = [...pool].sort((a, b) => b.paid / b.shops - a.paid / a.shops || b.shops - a.shops)[0];
  const rate = Math.round((best.paid / best.shops) * 100);
  if (best.paid === 0) {
    return t("No door has turned a shop into a payer yet.", "بعد ولا باب حول متجر لدافع.");
  }
  return t(
    `${doorName(best.door, t)} turns the most shops into payers: ${rate}% of ${best.shops}.`,
    `${doorName(best.door, t)} يحول أكثر متاجر لدافعين: ${rate}% من ${best.shops}.`,
  );
}
