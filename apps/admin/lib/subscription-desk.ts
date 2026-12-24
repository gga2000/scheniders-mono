import { z } from "zod";
import { PLAN_KEYS } from "@scheniders/shared/plans";
import { ownerWhatsAppNumber, whatsAppChatLink } from "@/lib/owner-whatsapp";
import { fillStaffText, helloLine, staffTextBody, type StaffTextKey, type StaffTextOverrides } from "@/lib/staff-texts";
import { dayOf } from "@/lib/baghdad-day";
import { shopStop, type ShopStop, type ShopStopFacts } from "@/lib/shop-stop";
import { arabicDay } from "@scheniders/shared/trial-report";
import type { ConsoleLang } from "@/lib/console-lang";

/**
 * Merchants > Subscriptions: where each customer shop stands with its money.
 * The database names one state per shop and counts them
 * (admin_subscription_desk, migration 20261213193249), so the chips, the bar and
 * the list cannot disagree. This file is what the route checks of that answer
 * and what the screen says about each state.
 */

/** The states, most urgent first: the order the list comes in and the chips stand in. */
export const SUBSCRIPTION_STATES = [
  "unpaid_locked",
  "trial_unpaid",
  "renew_short",
  "trial_ending",
  "renewal_off",
  "trial",
  "free",
  "paying",
  "on_hold",
  "internal",
  "left",
] as const;
export type SubscriptionState = (typeof SUBSCRIPTION_STATES)[number];

type Tone = "red" | "amber" | "blue" | "green" | "violet" | "grey";

export const STATE_FACTS: Readonly<Record<SubscriptionState, { label: string; hint: string; tone: Tone }>> = {
  unpaid_locked: { label: "Unpaid, locked", hint: "The month was not paid. The shop is locked.", tone: "red" },
  trial_unpaid: { label: "Trial over, not paid", hint: "The trial ended and nothing was paid. The shop is locked.", tone: "red" },
  renew_short: { label: "Renews soon, wallet short", hint: "Renews within 7 days and the wallet is under the plan price.", tone: "amber" },
  trial_ending: { label: "Trial ending soon", hint: "On trial, ending within 3 days.", tone: "amber" },
  renewal_off: { label: "Renewal off", hint: "Renewal is switched off: the next month will not be charged.", tone: "violet" },
  trial: { label: "Trial running", hint: "On trial, more than 3 days left.", tone: "blue" },
  free: { label: "Active, not paid for", hint: "Active on days nobody paid for: free days, a gift or a staff switch.", tone: "grey" },
  paying: { label: "Paying", hint: "A paid month covers today.", tone: "green" },
  on_hold: { label: "On hold", hint: "Staff put the shop on hold.", tone: "grey" },
  internal: { label: "Internal", hint: "Our own shop. Never billed.", tone: "grey" },
  left: { label: "Left us", hint: "Cancelled.", tone: "grey" },
};

/** STATE_FACTS' words in Arabic, for the Merchants page in Arabic. */
const STATE_WORDS_AR: Readonly<Record<SubscriptionState, { label: string; hint: string }>> = {
  unpaid_locked: { label: "ما دافع، مقفول", hint: "الشهر ما اندفع. المتجر مقفول." },
  trial_unpaid: { label: "خلصت التجربة وما دفع", hint: "التجربة خلصت وما اندفع شي. المتجر مقفول." },
  renew_short: { label: "يتجدد قريب، المحفظة ناقصة", hint: "يتجدد خلال 7 أيام والمحفظة أقل من سعر الباقة." },
  trial_ending: { label: "التجربة تخلص قريب", hint: "بالتجربة، تخلص خلال 3 أيام." },
  renewal_off: { label: "التجديد مطفي", hint: "التجديد مطفي: الشهر الجاي ما ينسحب." },
  trial: { label: "بالتجربة", hint: "بالتجربة، باقي أكثر من 3 أيام." },
  free: { label: "فعّال بلا دفع", hint: "فعّال بأيام محد دفعها: أيام مجانية، هدية أو تشغيل من الموظفين." },
  paying: { label: "يدفع", hint: "اليوم مغطّى بشهر مدفوع." },
  on_hold: { label: "موقوف", hint: "الموظفين وقّفوا المتجر." },
  internal: { label: "داخلي", hint: "متجرنا. ما ينحسب عليه أبد." },
  left: { label: "طلع", hint: "لغى اشتراكه." },
};

/** A state's facts in the page's language. */
export function stateFacts(state: SubscriptionState, lang: ConsoleLang = "en"): { label: string; hint: string; tone: Tone } {
  const facts = STATE_FACTS[state];
  return lang === "ar" ? { ...facts, ...STATE_WORDS_AR[state] } : facts;
}

/** The chips that always show; the rest sit under "More" until one of them has shops. */
export const MAIN_STATES: readonly SubscriptionState[] = [
  "trial",
  "trial_ending",
  "trial_unpaid",
  "paying",
  "renew_short",
  "unpaid_locked",
];

const stateSchema = z.enum(SUBSCRIPTION_STATES);
const instant = z.string().nullable();

export const deskShopSchema = z.object({
  id: z.string(),
  code: z.string(),
  name: z.string().nullable(),
  slug: z.string().nullable(),
  plan: z.string(),
  city: z.string().nullable(),
  phone: z.string().nullable(),
  email: z.string().nullable(),
  logo_url: z.string().nullable(),
  state: stateSchema,
  due_at: instant,
  trial_ends_at: instant,
  renews_at: instant,
  auto_renew: z.boolean().nullable(),
  pending_plan: z.string().nullable(),
  plan_price_iqd: z.number(),
  wallet_iqd: z.number(),
  short_iqd: z.number(),
  lock_since: instant,
  paying_since: instant,
  paid_now: z.boolean(),
  created_at: z.string(),
  orders_30d: z.number(),
  fees_30d: z.number(),
  order_sparkline: z.array(z.number()),
  last_order_at: instant,
  /** Every order the shop ever took. */
  orders_total: z.number(),
  /** Products not archived. */
  products: z.number(),
  team_members: z.number(),
  prime_linked: z.boolean(),
  /** Orders a locked shop's store may still take; null when the shop is not locked. */
  lock_orders_left: z.number().nullable(),
  /** The last sign-in of anyone in the shop; null when nobody ever signed in. */
  last_seen_at: instant,
  owner_admin_id: z.string().nullable(),
  last_call: z.object({ at: z.string(), by: z.string(), outcome: z.string() }).nullable(),
});

export const deskAnswerSchema = z.object({
  total: z.number(),
  all: z.number(),
  counts: z.record(z.string(), z.number()),
  bar: z.object({
    shops: z.number(),
    paying: z.number(),
    new_paying_30d: z.number(),
    plan_prices_iqd: z.number(),
    fees_30d_iqd: z.number(),
    renews_7d: z.number(),
    renews_7d_short: z.number(),
    locked: z.number(),
    trials: z.number(),
    trials_ending: z.number(),
  }),
  shops: z.array(deskShopSchema),
});

export type DeskShop = z.infer<typeof deskShopSchema> & {
  owner_name: string | null;
  /** What its stop day is worked out from (lib/shop-stop); null when that could not be read. */
  stop_facts?: ShopStopFacts | null;
};
export type DeskAnswer = Omit<z.infer<typeof deskAnswerSchema>, "shops"> & { shops: DeskShop[]; page: number; limit: number };

export const DESK_PAGE_SIZE = 50;

/** What the route reads of its query. An unknown state or plan is a bad request, never "all". */
export const deskQuerySchema = z.object({
  state: stateSchema.optional(),
  plan: z.enum(PLAN_KEYS).optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).max(1000).default(1),
});

export interface DeskFilters {
  state: SubscriptionState | null;
  plan: string | null;
  search: string;
  page: number;
}

export function deskParams(f: DeskFilters): URLSearchParams {
  const params = new URLSearchParams({ page: String(f.page) });
  if (f.state) params.set("state", f.state);
  if (f.plan) params.set("plan", f.plan);
  if (f.search.trim()) params.set("search", f.search.trim());
  return params;
}

export function deskKey(f: DeskFilters) {
  return ["admin", "merchants", "subscriptions", { state: f.state, plan: f.plan, search: f.search.trim(), page: f.page }] as const;
}

/** Whether the wallet pays the next month: only a shop whose month renews has that question. */
export function coversNextCharge(shop: Pick<DeskShop, "state" | "short_iqd" | "auto_renew" | "renews_at">): boolean | null {
  if (!shop.renews_at || shop.auto_renew === false) return null;
  if (shop.state !== "paying" && shop.state !== "renew_short" && shop.state !== "free") return null;
  return shop.short_iqd <= 0;
}

/** The day the shop stops, or that its wallet covers the next charge. "none" too when the facts were not read. */
export function deskStop(shop: Pick<DeskShop, "stop_facts">, now: Date = new Date()): ShopStop {
  return shop.stop_facts ? shopStop(shop.stop_facts, now) : { kind: "none" };
}

/** A paying shop that stops within these days is asked for money, whatever its wallet holds today. */
const ASK_DAYS = 7;

/**
 * The state the owner is written to about: the shop's own, or "renews soon,
 * wallet short" for a paying shop that has the plan price today and will not
 * on its renewal day, once its order fees are taken.
 */
export function askState(shop: Pick<DeskShop, "state" | "stop_facts">, now: Date = new Date()): SubscriptionState {
  if (shop.state !== "paying" && shop.state !== "free") return shop.state;
  const stop = deskStop(shop, now);
  return stop.kind === "stops" && stop.reason === "short" && stop.daysUntil <= ASK_DAYS ? "renew_short" : shop.state;
}

/**
 * The message staff send the owner from their own WhatsApp, written for the
 * shop's state (Iraqi dialect, as the merchant app speaks). Null for a state
 * with nothing to ask, or a number that is not an Iraqi mobile.
 */
export function reminderLink(
  shop: Pick<DeskShop, "state" | "phone" | "name" | "short_iqd" | "plan_price_iqd" | "stop_facts" | "due_at">,
  overrides: StaffTextOverrides = {},
  now: Date = new Date(),
): string | null {
  const number = ownerWhatsAppNumber(shop.phone);
  if (!number) return null;
  const hello = helloLine(shop.name);
  const iqd = (n: number) => `${Math.round(n).toLocaleString("en-US")} د.ع`;
  const key = REMINDER_TEXT_KEY[askState(shop, now)];
  // The day and the missing money are the ones the card and the shop window show.
  const stop = deskStop(shop, now);
  const day = stop.kind !== "none" ? stop.day : shop.due_at ? dayOf(shop.due_at) : null;
  const short = stop.kind === "stops" && stop.reason === "short" ? stop.short : shop.short_iqd;
  if (!key) return whatsAppChatLink(number, hello);
  return whatsAppChatLink(
    number,
    fillStaffText(staffTextBody(key, overrides), {
      hello,
      plan_price: iqd(shop.plan_price_iqd),
      short: iqd(short),
      due_day: day === null ? "قريب" : day === dayOf(now) ? "اليوم" : `يوم ${arabicDay(day)}`,
    }),
  );
}

/** Each state's text on the WhatsApp texts page (lib/staff-texts), where a super admin may reword it. */
const REMINDER_TEXT_KEY: Partial<Record<DeskShop["state"], StaffTextKey>> = {
  unpaid_locked: "subscription.unpaid_locked",
  trial_unpaid: "subscription.trial_unpaid",
  renew_short: "subscription.renew_short",
  trial_ending: "subscription.trial_ending",
  renewal_off: "subscription.renewal_off",
};
