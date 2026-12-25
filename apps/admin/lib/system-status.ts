import { z } from "zod";
import { isSupportOpen } from "@scheniders/shared/support-hours";
import type { ConsoleLang } from "@/lib/console-lang";
import { baghdadHour } from "@/lib/baghdad-day";
import { countAr, formatDay, formatTime, hoursAr, minutesAr, spanWords, type ArabicCount } from "@/lib/format";
import { jobLabel } from "@/lib/hourly-jobs";

/**
 * «System status» (build plan package 1, 16 Dec): is every part of Fermi
 * working right now. Every 5 minutes the scheduled check reads the signals
 * (system_status_signals and a few calls of its own), judges each part here
 * and records one row per part (system_record_checks), which also sends the
 * push when a part turns red. The page draws the last 24 hours.
 *
 * The rules live here, as plain functions, so each is tested with the
 * numbers that make it red. Red is only for "not working": a part that
 * needs a look is amber, and nothing that is merely quiet is red.
 */

export const PARTS = ["orders", "store", "prime", "hourly_jobs", "admin_lists", "receipts", "phone_alerts", "whatsapp"] as const;
export const partSchema = z.enum(PARTS);
export type Part = z.infer<typeof partSchema>;

/** ok = running, warn = needs a look, down = not working, off = not watched (a super admin's choice), unknown = nothing to check. */
export const stateSchema = z.enum(["ok", "warn", "down", "off", "unknown"]);
export type PartState = z.infer<typeof stateSchema>;

/** What a check found, in numbers: the page writes it in either language, the push in English. */
export const detailSchema = z.discriminatedUnion("code", [
  // Orders coming in
  z.object({ code: z.literal("orders_ok"), minutes: z.number().nullable(), lastHour: z.number(), usualHour: z.number() }),
  z.object({ code: z.literal("orders_stopped"), minutes: z.number(), lastHour: z.number(), usualHour: z.number() }),
  z.object({ code: z.literal("orders_quiet"), at: z.string(), minutes: z.number(), lastHour: z.number(), usualHour: z.number() }),
  z.object({ code: z.literal("orders_none"), lastHour: z.number(), usualHour: z.number() }),
  // Store pages
  z.object({ code: z.literal("store_ok"), ms: z.number() }),
  z.object({ code: z.literal("store_slow"), ms: z.number() }),
  z.object({ code: z.literal("store_failed"), status: z.number().nullable() }),
  z.object({ code: z.literal("store_no_demo") }),
  z.object({ code: z.literal("store_no_checkout"), error: z.string() }),
  // Prime courier link
  z.object({ code: z.literal("prime_ok"), syncedAt: z.string().nullable(), links: z.number() }),
  z.object({ code: z.literal("prime_login_refused"), links: z.number() }),
  z.object({ code: z.literal("prime_stale"), minutes: z.number().nullable(), links: z.number() }),
  z.object({ code: z.literal("prime_errors"), withError: z.number(), stuck: z.number(), links: z.number() }),
  z.object({ code: z.literal("prime_no_links") }),
  // Hourly jobs
  z.object({ code: z.literal("jobs_ok") }),
  z.object({ code: z.literal("jobs_failed"), problems: z.number(), first: z.string(), job: z.string().optional() }),
  // Admin lists
  z.object({ code: z.literal("lists_ok"), total: z.number(), slowestMs: z.number() }),
  z.object({ code: z.literal("lists_slow"), total: z.number(), slowestMs: z.number(), slowest: z.string() }),
  z.object({ code: z.literal("lists_failed"), total: z.number(), failed: z.array(z.string()) }),
  // Receipts queue
  z.object({ code: z.literal("receipts_none") }),
  z.object({ code: z.literal("receipts_waiting"), waiting: z.number(), oldestMinutes: z.number() }),
  z.object({ code: z.literal("receipts_long"), waiting: z.number(), oldestMinutes: z.number() }),
  // Phone alerts
  z.object({ code: z.literal("phone_ok"), lastSentAt: z.string().nullable(), sentHour: z.number() }),
  z.object({ code: z.literal("phone_some_failed"), sentHour: z.number(), failedHour: z.number() }),
  z.object({ code: z.literal("phone_failing"), failedHour: z.number() }),
  // WhatsApp sender
  z.object({ code: z.literal("whatsapp_ok") }),
  z.object({ code: z.literal("whatsapp_refused"), since: z.string() }),
  z.object({ code: z.literal("off") }),
  // A check that could not run at all
  z.object({ code: z.literal("check_failed") }),
]);
export type CheckDetail = z.infer<typeof detailSchema>;

export interface Judged {
  state: PartState;
  detail: CheckDetail;
}

// ---------------------------------------------------------------------------
// The signals one round reads
// ---------------------------------------------------------------------------

const count = z.coerce.number().int().nonnegative();
const when = z.string().nullable();

/** system_status_signals: one jsonb for the round. */
export const signalsSchema = z.object({
  orders: z.object({
    last_order_at: when,
    last_hour: count,
    today: count,
    usual_hour: z.coerce.number().nonnegative(),
    by_hour: z.array(count).length(24),
    shops_today: count,
  }),
  prime: z.object({
    links: count,
    last_synced_at: when,
    stale_links: count,
    login_refused: count,
    with_error: count,
    error_sample: z.string().nullable(),
    stuck_changes: count,
  }),
  phone_alerts: z.object({ sent_hour: count, failed_hour: count, last_sent_at: when }),
  receipts: z.object({ waiting: count, oldest_at: when }),
  demo_store_slug: z.string().nullable(),
  parts_off: z.array(z.string()),
});
export type Signals = z.infer<typeof signalsSchema>;

const MINUTE = 60_000;

const minutesBetween = (at: string, nowMs: number) => Math.max(0, Math.round((nowMs - Date.parse(at)) / MINUTE));
const minutesSince = (at: string | null, nowMs: number) => (at === null ? null : minutesBetween(at, nowMs));

export { baghdadHour } from "@/lib/baghdad-day";

// ---------------------------------------------------------------------------
// The rules, one per part
// ---------------------------------------------------------------------------

/** From 10 AM to midnight Baghdad, the hours shoppers order in. */
export const BUSY_FROM_HOUR = 10;
/** The usual orders per hour at this time of the week before a stop can be red: below it, a quiet hour is normal. */
export const ORDERS_BUSY_ENOUGH = 2;
/** A stop is red after three usual gaps between orders, and never before 45 minutes. */
export const ORDERS_STOP_FLOOR_MIN = 45;
/** A whole day with no order in any store needs a look, whatever the hour: a stop is not over because its busy hour is. */
export const ORDERS_QUIET_MIN = 24 * 60;

/**
 * Orders coming in: red when, in busy hours, no order came for three times
 * the usual gap for this hour of the week (the same hour of the same
 * weekday, last 4 weeks), and only when that hour usually brings 2 or more.
 * Amber outside those hours once a whole day passed with no order, and at any
 * hour when the demo store could still place one just now (`checkoutWorks`):
 * a day of silence with a working checkout is missing shoppers, not a break.
 */
export function judgeOrders(o: Signals["orders"], nowMs: number, checkoutWorks = false): Judged {
  const minutes = minutesSince(o.last_order_at, nowMs);
  const base = { lastHour: o.last_hour, usualHour: o.usual_hour };
  if (minutes === null) return { state: "warn", detail: { code: "orders_none", ...base } };
  const busy = baghdadHour(nowMs) >= BUSY_FROM_HOUR;
  const quietDay = minutes >= ORDERS_QUIET_MIN;
  if (busy && o.usual_hour >= ORDERS_BUSY_ENOUGH && !(quietDay && checkoutWorks)) {
    const limit = Math.max(ORDERS_STOP_FLOOR_MIN, (3 * 60) / o.usual_hour);
    if (minutes > limit) return { state: "down", detail: { code: "orders_stopped", minutes, ...base } };
  }
  if (o.last_order_at !== null && quietDay) {
    return { state: "warn", detail: { code: "orders_quiet", at: o.last_order_at, minutes, ...base } };
  }
  return { state: "ok", detail: { code: "orders_ok", minutes, ...base } };
}

/** A store page slower than this needs a look; twice past the hard limit is red. */
export const STORE_SLOW_MS = 2500;
export const STORE_HARD_MS = 5000;

/** One try to open the store page: its HTTP status (null when it never answered) and how long it took. */
export interface StoreTry {
  status: number | null;
  ms: number;
}

/** system_rehearse_order: an order placed at the demo store and taken back; null when it has nothing to sell. */
export const rehearsalSchema = z.object({ ok: z.boolean(), error: z.string().optional() }).nullable();

/** What stops the demo store from taking an order, or null when an order goes through. */
export type CheckoutFault = string | null;

/** The order route's fault as the check writes it: the error it answered with, or null for silence. */
export function routeFault(status: number | null): string {
  return status === null ? "the order route does not answer" : `the order route answers error ${status}`;
}

/**
 * Store pages: the demo store's front page is opened, twice when the first
 * try fails or is past 5 seconds. Red when both fail; amber when slow. A
 * store that opens but cannot take an order is red whatever the hour: no
 * shopper has to be refused first.
 */
export function judgeStore(tries: StoreTry[] | null, checkoutFault: CheckoutFault): Judged {
  if (checkoutFault !== null) return { state: "down", detail: { code: "store_no_checkout", error: checkoutFault } };
  if (tries === null) return { state: "unknown", detail: { code: "store_no_demo" } };
  const good = tries.filter((t) => t.status !== null && t.status < 400 && t.ms <= STORE_HARD_MS);
  if (good.length === 0) {
    const last = tries[tries.length - 1];
    return { state: "down", detail: { code: "store_failed", status: last?.status ?? null } };
  }
  const ms = Math.min(...good.map((t) => t.ms));
  return ms > STORE_SLOW_MS ? { state: "warn", detail: { code: "store_slow", ms } } : { state: "ok", detail: { code: "store_ok", ms } };
}

/** Prime is read every 5 minutes; no read for this long on every link is red. */
export const PRIME_STALE_MIN = 30;

/**
 * Prime courier link: red when Prime refuses our login, or when no linked
 * shop's statuses were read for 30 minutes (the sync runs every 5); amber
 * when a shop's last run had errors or a change has waited an hour.
 */
export function judgePrime(p: Signals["prime"], nowMs: number): Judged {
  if (p.links === 0) return { state: "unknown", detail: { code: "prime_no_links" } };
  if (p.login_refused > 0) return { state: "down", detail: { code: "prime_login_refused", links: p.links } };
  const minutes = minutesSince(p.last_synced_at, nowMs);
  if (minutes === null || minutes > PRIME_STALE_MIN) return { state: "down", detail: { code: "prime_stale", minutes, links: p.links } };
  if (p.with_error > 0 || p.stuck_changes > 0) {
    return { state: "warn", detail: { code: "prime_errors", withError: p.with_error, stuck: p.stuck_changes, links: p.links } };
  }
  return { state: "ok", detail: { code: "prime_ok", syncedAt: p.last_synced_at, links: p.links } };
}

/** Hourly jobs: red when any database or scheduled job failed or stopped (lib/hourly-check.ts finds them). */
export function judgeJobs(problems: { job: string }[]): Judged {
  const first = problems[0];
  if (!first) return { state: "ok", detail: { code: "jobs_ok" } };
  return { state: "down", detail: { code: "jobs_failed", problems: problems.length, first: jobLabel(first.job), job: first.job } };
}

/** A list slower than this needs a look. */
export const LIST_SLOW_MS = 3000;

/** One list the admin app reads, called with its own (service role) rights. */
export interface ListTry {
  name: string;
  ok: boolean;
  ms: number;
}

/** Admin lists: red when any list the admin app reads gives an error (the 14 Dec outage); amber when one is slow. */
export function judgeLists(tries: ListTry[]): Judged {
  const failed = tries.filter((t) => !t.ok).map((t) => t.name);
  if (failed.length > 0) return { state: "down", detail: { code: "lists_failed", total: tries.length, failed } };
  const slowest = [...tries].sort((a, b) => b.ms - a.ms)[0];
  const slowestMs = slowest?.ms ?? 0;
  if (slowest && slowestMs > LIST_SLOW_MS) {
    return { state: "warn", detail: { code: "lists_slow", total: tries.length, slowestMs, slowest: slowest.name } };
  }
  return { state: "ok", detail: { code: "lists_ok", total: tries.length, slowestMs } };
}

/** A receipt waiting longer than this, inside support hours, needs a look. Never red: money is safe, only slow. */
export const RECEIPT_LONG_MIN = 120;

export function judgeReceipts(r: Signals["receipts"], nowMs: number): Judged {
  const oldest = minutesSince(r.oldest_at, nowMs);
  if (r.waiting === 0 || oldest === null) return { state: "ok", detail: { code: "receipts_none" } };
  if (oldest > RECEIPT_LONG_MIN && isSupportOpen(nowMs)) {
    return { state: "warn", detail: { code: "receipts_long", waiting: r.waiting, oldestMinutes: oldest } };
  }
  return { state: "ok", detail: { code: "receipts_waiting", waiting: r.waiting, oldestMinutes: oldest } };
}

/** Failed order alerts in the last hour, with none sent, before it is red. */
export const PHONE_FAILING_AT = 5;

/** Phone alerts: red when 5 or more order alerts failed in the last hour and none went out; amber when some failed. */
export function judgePhone(p: Signals["phone_alerts"]): Judged {
  if (p.failed_hour >= PHONE_FAILING_AT && p.sent_hour === 0) return { state: "down", detail: { code: "phone_failing", failedHour: p.failed_hour } };
  if (p.failed_hour > 0) return { state: "warn", detail: { code: "phone_some_failed", sentHour: p.sent_hour, failedHour: p.failed_hour } };
  return { state: "ok", detail: { code: "phone_ok", lastSentAt: p.last_sent_at, sentHour: p.sent_hour } };
}

/** WhatsApp sender: red when Interakt refuses our sends (a refusal newer than the last good send). */
export function judgeWhatsapp(refusedAt: string | null, sentAt: string | null): Judged {
  if (refusedAt !== null && (sentAt === null || refusedAt > sentAt)) return { state: "down", detail: { code: "whatsapp_refused", since: refusedAt } };
  return { state: "ok", detail: { code: "whatsapp_ok" } };
}

// ---------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------

/** Each part's name and what it is, in both languages (Iraqi Arabic). Never that it is well: the line stands beside a red state too. */
export const PART_WORDS: Record<Part, { en: [string, string]; ar: [string, string] }> = {
  orders: { en: ["Orders coming in", "What shoppers order in the stores"], ar: ["الطلبات الداخلة", "طلبات الزباين من المتاجر"] },
  store: { en: ["Store pages", "Opening a store and ordering from it"], ar: ["صفحات المتاجر", "فتح المتجر والطلب منه"] },
  prime: { en: ["Prime courier link", "Sending parcels, following their status"], ar: ["ربط برايم", "إرسال الطرود لبرايم ومتابعة حالتها"] },
  hourly_jobs: { en: ["Hourly jobs", "Renewals, reminders, clean-up"], ar: ["شغل النظام كل ساعة", "التجديد والتذكيرات والتنظيف"] },
  admin_lists: { en: ["Admin lists", "The lists staff open in this app"], ar: ["قوائم الإدارة", "القوائم اللي يفتحها الفريق هنا"] },
  receipts: { en: ["Receipts queue", "Shops' receipts for us to check"], ar: ["وصولات التحويل", "وصولات المتاجر اللي لازم نفحصها"] },
  phone_alerts: { en: ["Phone alerts", "The ring for a new order"], ar: ["تنبيهات الموبايل", "رنة الطلب الجديد على الموبايل"] },
  whatsapp: { en: ["WhatsApp sender", "Shop messages to customers"], ar: ["مرسل الواتساب", "رسائل المتاجر للزباين"] },
};

export function partName(part: Part, lang: ConsoleLang): string {
  return PART_WORDS[part][lang][0];
}

/** The state's word on its chip. */
export function stateWord(state: PartState, detail: CheckDetail, lang: ConsoleLang): string {
  const ar = lang === "ar";
  if (state === "off") return ar ? "ما نراقبه" : "Not watched";
  if (detail.code === "check_failed") return ar ? "ما انفحص" : "Not checked";
  if (state === "unknown") return ar ? "ماكو شي نفحصه" : "Nothing to check";
  switch (detail.code) {
    case "lists_ok":
      return ar ? `كلها تفتح (${detail.total})` : `All ${detail.total} load`;
    case "receipts_waiting":
    case "receipts_long":
      return ar ? `${detail.waiting} بالانتظار` : `${detail.waiting} waiting`;
    case "receipts_none":
      return ar ? "ماكو انتظار" : "None waiting";
    default:
      break;
  }
  if (state === "down") return ar ? "واكف" : "Not working";
  if (state === "warn") return ar ? "يحتاج نظرة" : "Needs a look";
  return ar ? "شغال" : "Running";
}

/** The lists the check reads (lib/system-checks.ts), each with its page's Arabic name and address. */
export const LIST_PAGES: Readonly<Record<string, { ar: string; href: string }>> = {
  Subscriptions: { ar: "الاشتراكات", href: "/merchants" },
  "Payments to check": { ar: "الدفعات", href: "/payments" },
  "Shops at risk": { ar: "متاجر بخطر", href: "/health" },
  "Support, shops needing us": { ar: "متاجر تحتاجنا بالدعم", href: "/support?view=needs" },
  "Support tasks": { ar: "شغلات الدعم", href: "/support?view=today" },
  "Wallets running out": { ar: "محافظ دا تخلص", href: "/payments?tab=needs-money" },
  Trials: { ar: "التجارب", href: "/trials" },
  "Trials, 7-day track": { ar: "التجارب، مسار 7 أيام", href: "/trials" },
  "Weekly numbers": { ar: "أرقام الأسبوع", href: "/weekly-numbers" },
  "Paying shops": { ar: "المتاجر الدافعة", href: "/paying" },
  "All orders": { ar: "كل الطلبات", href: "/all-orders" },
};

/** A checked list's name in the page's language; one no longer checked keeps the English name it was stored with. */
function listName(name: string, lang: ConsoleLang): string {
  return lang === "ar" ? (LIST_PAGES[name]?.ar ?? name) : name;
}

export function listNames(names: readonly string[], lang: ConsoleLang): string {
  return names.map((name) => listName(name, lang)).join(lang === "ar" ? "، " : ", ");
}

const HOURS_AR: ArabicCount = { one: "ساعة", two: "ساعتين", few: "ساعات" };
const JOBS_AR: ArabicCount = { one: "شغلة", two: "شغلتين", few: "شغلات" };

function ago(minutes: number, lang: ConsoleLang): string {
  if (lang === "ar") {
    if (minutes < 1) return "هسه";
    if (minutes < 60) return `قبل ${minutesAr(minutes)}`;
    return `قبل ${countAr(Math.round(minutes / 60), HOURS_AR)}`;
  }
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  return `${Math.round(minutes / 60)} h ago`;
}

function noOrderSince(atMs: number, nowMs: number, lang: ConsoleLang): string {
  const day = formatDay(atMs, new Date(nowMs), lang);
  return lang === "ar" ? `ماكو طلب من ${day}` : `no order since ${day}`;
}

/** Minutes, then hours, then the day itself: "no order for 4354 min" tells nobody anything. */
function noOrderFor(minutes: number, nowMs: number, lang: ConsoleLang): string {
  if (minutes >= ORDERS_QUIET_MIN) return noOrderSince(nowMs - minutes * MINUTE, nowMs, lang);
  if (minutes < 120) return lang === "ar" ? `ماكو طلب من ${minutesAr(minutes)}` : `no order for ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return lang === "ar" ? `ماكو طلب من ${hoursAr(hours)}` : `no order for ${hours} h`;
}

/** Why the demo store took no order. What the database answered stays in its own words: the fix is found by them. */
export function checkoutFaultWords(error: string, lang: ConsoleLang): string {
  if (lang === "en") return error;
  if (error === routeFault(null)) return "مسار الطلب ما يجاوب";
  const status = Number(/\d+$/.exec(error)?.[0]);
  return error === routeFault(status) ? `مسار الطلب يرجع خطأ ${status}` : error;
}

function seconds(ms: number, lang: ConsoleLang = "en"): string {
  return `${(ms / 1000).toFixed(1)}${lang === "ar" ? " ثانية" : " s"}`;
}

/** The one fact beside a part: what the check saw, written for a person. */
export function factLine(detail: CheckDetail, lang: ConsoleLang, nowMs: number = Date.now()): string {
  const ar = lang === "ar";
  switch (detail.code) {
    case "orders_ok":
      return detail.minutes === null ? (ar ? "ماكو طلب بعد" : "no order yet") : ar ? `آخر طلب ${ago(detail.minutes, lang)}` : `last order ${ago(detail.minutes, lang)}`;
    case "orders_stopped":
      return ar
        ? `${noOrderFor(detail.minutes, nowMs, lang)}، والعادة ${detail.usualHour} بالساعة`
        : `${noOrderFor(detail.minutes, nowMs, lang)}, usually ${detail.usualHour} an hour`;
    case "orders_quiet":
      return noOrderSince(Date.parse(detail.at), nowMs, lang);
    case "orders_none":
      return ar ? "ماكو طلبات بآخر 29 يوم" : "no orders in the last 29 days";
    case "store_ok":
    case "store_slow":
      return ar ? `تفتح بـ ${seconds(detail.ms, lang)}` : `opens in ${seconds(detail.ms)}`;
    case "store_failed":
      return detail.status === null ? (ar ? "ما تجاوب" : "does not answer") : ar ? `ترجع خطأ ${detail.status}` : `answers error ${detail.status}`;
    case "store_no_checkout":
      return ar ? "تفتح بس ما تاخذ طلب" : "opens but takes no order";
    case "store_no_demo":
      return ar ? "ماكو متجر تجريبي نفتحه" : "no demo store to open";
    case "prime_ok":
      return detail.syncedAt === null ? "" : `${ar ? "آخر قراءة" : "last read"} ${ago(minutesBetween(detail.syncedAt, nowMs), lang)}`;
    case "prime_login_refused":
      return ar ? "برايم رافض دخولنا" : "Prime refuses our login";
    case "prime_stale":
      return detail.minutes === null
        ? ar
          ? "ما انقرت أي حالة بعد"
          : "no status read yet"
        : ar
          ? `ماكو قراءة من ${spanWords(detail.minutes, lang)}`
          : `no status read for ${spanWords(detail.minutes)}`;
    case "prime_errors":
      return ar
        ? `${detail.withError} ربط بيه أخطاء، ${detail.stuck} تعديل معلق`
        : `${detail.withError} with errors, ${detail.stuck} changes waiting`;
    case "prime_no_links":
      return ar ? "ماكو متجر مربوط ببرايم" : "no shop linked to Prime";
    case "jobs_ok":
      return ar ? "كله اشتغل" : "every job ran";
    case "jobs_failed":
      if (detail.problems > 1) return ar ? `${countAr(detail.problems, JOBS_AR)} ما اشتغلت` : `${detail.problems} jobs did not run`;
      // A row from before 25 Dec 2026 kept only the English name.
      return `${detail.job === undefined ? detail.first : jobLabel(detail.job, lang)} ${ar ? "ما اشتغلت" : "did not run"}`;
    case "lists_ok":
      return ar ? `أبطأ وحدة ${seconds(detail.slowestMs, lang)}` : `slowest ${seconds(detail.slowestMs)}`;
    case "lists_slow":
      return ar ? `${listName(detail.slowest, lang)} تاخذ ${seconds(detail.slowestMs, lang)}` : `${detail.slowest} takes ${seconds(detail.slowestMs)}`;
    case "lists_failed":
      return ar ? `ما تفتح: ${listNames(detail.failed, lang)}` : `could not load: ${listNames(detail.failed, lang)}`;
    case "receipts_none":
      return ar ? "كلشي انفحص" : "all checked";
    case "receipts_waiting":
    case "receipts_long":
      return ar ? `أطول انتظار ${spanWords(detail.oldestMinutes, lang)}` : `longest ${spanWords(detail.oldestMinutes)}`;
    case "phone_ok":
      if (detail.lastSentAt === null) return ar ? "ما انرسل شي بآخر يومين" : "none sent in 2 days";
      return `${ar ? "آخر تنبيه" : "last sent"} ${ago(minutesBetween(detail.lastSentAt, nowMs), lang)}`;
    case "phone_some_failed":
      return ar ? `${detail.failedHour} فشلت و${detail.sentHour} وصلت بآخر ساعة` : `${detail.failedHour} failed, ${detail.sentHour} sent this hour`;
    case "phone_failing":
      return ar ? `${detail.failedHour} فشلت وولا وحدة وصلت` : `${detail.failedHour} failed, none sent this hour`;
    case "whatsapp_ok":
      return ar ? "الرسائل تطلع" : "messages go out";
    case "whatsapp_refused":
      return ar ? `إنتراكت رافض من ${formatTime(detail.since)}` : `Interakt refuses since ${formatTime(detail.since)}`;
    case "off":
      return ar ? "ساكت، بلا تنبيهات" : "silent, no alerts";
    case "check_failed":
      return ar ? "الفحص نفسه ما اشتغل" : "the check itself could not run";
  }
}

/** The fact as a check stores it and the phone alert says it: in English, and with why the store took no order. */
export function storedFact(detail: CheckDetail): string {
  const fact = factLine(detail, "en");
  return detail.code === "store_no_checkout" ? `${fact}: ${detail.error}` : fact;
}

/** Which tone a state draws in. */
export const STATE_TONE = { ok: "green", warn: "amber", down: "red", off: "grey", unknown: "grey" } as const;
