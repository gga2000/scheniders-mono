import { z } from "zod";
import { resolveGovernorate } from "@scheniders/shared";
import type { Tone } from "@/components/shared/kit";
import { dayOf } from "./baghdad-day";
import type { ConsoleLang } from "./console-lang";
import { formatDateKey, formatWhen } from "./format";

/*
 * Build plan package 5, "All stores" (ideas 31-34, 16 Dec 2026): every
 * shop's orders in one live stream and every shop's customers as one list of
 * people. Super admins only (view_all_stores). The database counts and
 * masks: no full phone number reaches the browser except through "Show
 * number", which the database writes to the staff log
 * (packages/supabase/migrations/20261216050000_admin_all_stores.sql).
 */

/** How often the stream and its numbers ask for anything new. */
export const ALL_STORES_POLL_MS = 15_000;
/** Orders per page of the stream. */
export const ORDERS_PAGE = 40;
/** People per page of the customers list. */
export const CUSTOMERS_PAGE = 50;

/* ---------- Order groups: the chips above the stream ---------- */

export const ORDER_GROUPS = [
  "new",
  "confirmed",
  "courier",
  "delivered",
  "refused",
  "no_answer",
  "cancelled",
  "on_hold",
  "refunded",
] as const;
export type OrderGroup = (typeof ORDER_GROUPS)[number];
/** A chip: a group, or the returns that come back to a shop. */
export type OrderChip = OrderGroup | "returns";

export const GROUP_META: Readonly<Record<OrderChip, { en: string; ar: string; tone: Tone }>> = {
  new: { en: "New", ar: "جديد", tone: "blue" },
  confirmed: { en: "Confirmed", ar: "مؤكد", tone: "blue" },
  courier: { en: "With courier", ar: "ويا المندوب", tone: "violet" },
  delivered: { en: "Delivered", ar: "توصّل", tone: "green" },
  refused: { en: "Refused", ar: "مرفوض", tone: "red" },
  no_answer: { en: "No answer", ar: "ما يرد", tone: "amber" },
  cancelled: { en: "Cancelled", ar: "ملغي", tone: "grey" },
  on_hold: { en: "On hold", ar: "معلّق", tone: "amber" },
  refunded: { en: "Refunded", ar: "رجع فلوسه", tone: "grey" },
  returns: { en: "Returns", ar: "استرجاع", tone: "grey" },
};

/** The order's own status in words, as the shop's Orders page writes it. */
const STATUS_WORDS: Readonly<Record<string, { en: string; ar: string }>> = {
  new: { en: "New", ar: "جديد" },
  contacted: { en: "Contacted", ar: "تم الاتصال" },
  confirmed: { en: "Confirmed", ar: "مؤكد" },
  in_transit: { en: "With courier", ar: "قيد التوصيل" },
  return_pending: { en: "Coming back", ar: "قيد الاسترجاع" },
  delivered: { en: "Delivered", ar: "تم التوصيل" },
  completed: { en: "Completed", ar: "مكتمل" },
  rejected: { en: "Refused", ar: "مرفوض" },
  cancelled: { en: "Cancelled", ar: "ملغي" },
  no_response: { en: "No answer", ar: "لم يرد" },
  suspended: { en: "On hold", ar: "معلق" },
  refund_delivered: { en: "Refunded", ar: "تم الاسترجاع" },
};

export function statusWords(status: string, lang: ConsoleLang): string {
  const words = STATUS_WORDS[status];
  if (!words) return status;
  return lang === "ar" ? words.ar : words.en;
}

export function groupTone(group: string): Tone {
  return (GROUP_META as Record<string, { tone: Tone }>)[group]?.tone ?? "grey";
}

/** A governorate's name from the code an order stores ("BGD"); the code itself when unknown. */
export function governorateName(code: string | null | undefined, lang: ConsoleLang): string {
  if (!code) return lang === "ar" ? "بدون محافظة" : "No governorate";
  const found = resolveGovernorate(code);
  if (!found) return code;
  return lang === "ar" ? found.name : found.name_en;
}

/** When an order came in, short enough for a column: "5 h ago" in the last day, then the day without its weekday. */
export function shortWhen(at: string, now: Date, lang: ConsoleLang): string {
  if (now.getTime() - Date.parse(at) < 24 * 60 * 60_000) return formatWhen(at, now, lang);
  const day = dayOf(at);
  return formatDateKey(day, day.slice(0, 4) !== dayOf(now).slice(0, 4), lang);
}

/** The time ranges the stream and its numbers can cover. */
export const RANGES = ["today", "7d", "30d", "all"] as const;
export type StoresRange = (typeof RANGES)[number];
export const RANGE_WORDS: Readonly<Record<StoresRange, { en: string; ar: string }>> = {
  today: { en: "Today", ar: "اليوم" },
  "7d": { en: "7 days", ar: "7 أيام" },
  "30d": { en: "30 days", ar: "30 يوم" },
  all: { en: "All time", ar: "كل الوقت" },
};

/* ---------- What the routes answer ---------- */

const shopSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  code: z.string().nullable(),
  logo: z.string().nullable(),
});
export type StoreShop = z.infer<typeof shopSchema>;

const itemSchema = z.object({
  name: z.string().nullable(),
  qty: z.number(),
  image: z.string().nullable(),
  variant: z.string().nullable(),
});

export const streamOrderSchema = z.object({
  id: z.string(),
  code: z.string().nullable(),
  at: z.string(),
  status: z.string(),
  group: z.string().nullable(),
  name: z.string().nullable(),
  phone: z.string().nullable(),
  second_phone: z.boolean(),
  city: z.string().nullable(),
  gov: z.string().nullable(),
  price: z.number(),
  is_return: z.boolean(),
  is_replacement: z.boolean(),
  source: z.string().nullable(),
  items: z.array(itemSchema),
  item_lines: z.number(),
  shop: shopSchema,
  /** The customer's id for the customer window; null for a number we cannot read. */
  person: z.string().nullable(),
});
export type StreamOrder = z.infer<typeof streamOrderSchema>;

export const ordersPageSchema = z.object({
  orders: z.array(streamOrderSchema),
  has_more: z.boolean(),
});
export type OrdersPage = z.infer<typeof ordersPageSchema>;

const groupsSchema = z.object({
  new: z.number(),
  confirmed: z.number(),
  courier: z.number(),
  delivered: z.number(),
  refused: z.number(),
  cancelled: z.number(),
  no_answer: z.number(),
  on_hold: z.number(),
  refunded: z.number(),
  returns: z.number(),
  all: z.number(),
});
export type GroupCounts = z.infer<typeof groupsSchema>;

export const stripSchema = z.object({
  today: z.object({
    orders: z.number(),
    value: z.number(),
    last_week_same_time: z.number(),
    shops: z.number(),
    hours: z.array(z.number()),
    hour_now: z.number(),
  }),
  shops_total: z.number(),
  delivered_30d: z.object({ delivered: z.number(), ended: z.number() }),
  range: z.object({
    orders: z.number(),
    value: z.number(),
    shops: z.number(),
    groups: groupsSchema,
    top_shops: z.array(shopSchema.extend({ orders: z.number(), value: z.number() })),
    governorates: z.array(z.object({ code: z.string(), orders: z.number() })),
  }),
  refreshed_at: z.string().nullable(),
});
export type OrdersStrip = z.infer<typeof stripSchema>;

export const storeShopsSchema = z.array(shopSchema.extend({ orders: z.number() }));
export type StoreShopOption = z.infer<typeof storeShopsSchema>[number];

export const customersSummarySchema = z.object({
  people: z.number(),
  many_shops: z.number(),
  buyers: z.number(),
  repeat: z.number(),
  spent: z.number(),
  usual_order: z.number().nullable(),
  refuse_often: z.number(),
  new_week: z.number(),
  top_line: z.number().nullable(),
  governorates: z.array(z.object({ code: z.string(), people: z.number() })),
  refreshed_at: z.string().nullable(),
});
export type CustomersSummary = z.infer<typeof customersSummarySchema>;

const personShopSchema = shopSchema.extend({ spent: z.number(), orders: z.number() });
export type PersonShop = z.infer<typeof personShopSchema>;

export const customerRowSchema = z.object({
  key: z.string(),
  name: z.string().nullable(),
  phone: z.string().nullable(),
  phones: z.number(),
  city: z.string().nullable(),
  gov: z.string().nullable(),
  first_at: z.string().nullable(),
  last_at: z.string().nullable(),
  orders: z.number(),
  delivered: z.number(),
  refused: z.number(),
  open: z.number(),
  spent: z.number(),
  shops: z.number(),
  top: z.boolean(),
  shop_list: z.array(personShopSchema),
});
export type CustomerRow = z.infer<typeof customerRowSchema>;

export const customersPageSchema = z.object({
  total: z.number(),
  rows: z.array(customerRowSchema),
});
export type CustomersPage = z.infer<typeof customersPageSchema>;

export const customerPhoneSchema = z.object({
  id: z.string(),
  masked: z.string(),
  main: z.boolean(),
  /** How the number joined the person: their own, a second number on an order, or a "Same person" link. */
  how: z.enum(["main", "order", "link"]),
  link: z.object({ id: z.string(), at: z.string(), by: z.string().nullable() }).nullable(),
});
export type CustomerPhone = z.infer<typeof customerPhoneSchema>;

export const customerOrderSchema = z.object({
  id: z.string(),
  code: z.string().nullable(),
  at: z.string(),
  status: z.string(),
  group: z.string().nullable(),
  price: z.number(),
  is_return: z.boolean(),
  city: z.string().nullable(),
  items: z.array(itemSchema),
  shop: shopSchema,
});
export type CustomerOrder = z.infer<typeof customerOrderSchema>;

export const customerDetailSchema = z.object({
  key: z.string(),
  name: z.string().nullable(),
  city: z.string().nullable(),
  gov: z.string().nullable(),
  first_at: z.string().nullable(),
  last_at: z.string().nullable(),
  orders: z.number(),
  delivered: z.number(),
  refused: z.number(),
  open: z.number(),
  spent: z.number(),
  shops: z.number(),
  usual_order: z.number().nullable(),
  names: z.array(z.string()),
  phones: z.array(customerPhoneSchema),
  shop_list: z.array(
    personShopSchema.extend({
      delivered: z.number(),
      refused: z.number(),
      first_at: z.string().nullable(),
      last_at: z.string().nullable(),
    }),
  ),
  order_list: z.array(customerOrderSchema),
  refreshed_at: z.string().nullable(),
});
export type CustomerDetail = z.infer<typeof customerDetailSchema>;
export type CustomerShopLine = CustomerDetail["shop_list"][number];

export const revealSchema = z.object({ phones: z.array(z.string()) });

/* ---------- What the pages send ---------- */

export const SEGMENTS = ["top", "many_shops", "repeat", "refuse", "new"] as const;
export type CustomerSegment = (typeof SEGMENTS)[number];
export const SEGMENT_WORDS: Readonly<Record<CustomerSegment, { en: string; ar: string; tone: Tone }>> = {
  top: { en: "Top spenders", ar: "أكثر ناس يصرفون", tone: "green" },
  many_shops: { en: "Bought from 2+ shops", ar: "اشتروا من أكثر من متجر", tone: "violet" },
  repeat: { en: "Came back", ar: "رجعوا اشتروا", tone: "blue" },
  refuse: { en: "Refuse often", ar: "يرفضون هواي", tone: "red" },
  new: { en: "New this week", ar: "جدد هذا الأسبوع", tone: "amber" },
};

export const SORTS = ["spent", "orders", "shops", "last", "first", "refused", "delivered_share"] as const;
export type CustomerSort = (typeof SORTS)[number];

/** A query string value that is one of `allowed`, or null. */
export function oneOf<T extends string>(value: string | null, allowed: readonly T[]): T | null {
  return value !== null && (allowed as readonly string[]).includes(value) ? (value as T) : null;
}

/** "Delivered of ended": a share only once enough parcels ended to mean something. */
export function deliveredShare(delivered: number, refused: number): number | null {
  const ended = delivered + refused;
  return ended > 0 ? delivered / ended : null;
}

/** Today against the same hour of the same weekday last week, in words. */
export function changeWords(now: number, before: number, lang: ConsoleLang): { text: string; tone: "good" | "bad" | "plain" } {
  if (before === 0) {
    if (now === 0) return { text: lang === "ar" ? "مثل الأسبوع الماضي" : "same as last week", tone: "plain" };
    return { text: lang === "ar" ? "الأسبوع الماضي ما كان أكو" : "none at this time last week", tone: "good" };
  }
  const change = Math.round(((now - before) / before) * 100);
  if (change === 0) return { text: lang === "ar" ? "مثل الأسبوع الماضي" : "same as last week", tone: "plain" };
  const up = change > 0;
  const text =
    lang === "ar"
      ? `${up ? "+" : "−"}${Math.abs(change)}% عن نفس اليوم الأسبوع الماضي (${before})`
      : `${up ? "+" : "−"}${Math.abs(change)}% on this time last week (${before})`;
  return { text, tone: up ? "good" : "bad" };
}
