import { daysAr, formatCount, formatDay, formatUntilDay, formatWhen } from "@/lib/format";
import { coversNextCharge, deskStop, type DeskShop } from "@/lib/subscription-desk";
import { stopTone, stopWords, type ShopStop } from "@/lib/shop-stop";
import { CALL_OUTCOME_LABELS, CALL_OUTCOME_LABELS_AR } from "@/lib/support";
import type { ConsoleLang } from "@/lib/console-lang";

type Tone = "red" | "amber" | "green" | "plain";

export interface ShopFacts {
  /** The state's clock: "Renews" / "in 19 days", "Locked for" / "3 days". */
  clock: { label: string; value: string; tone: Tone };
  /** What the next month costs, or what the shop owes. */
  charge: { label: string; value: string };
  /**
   * The day the shop stops and what it lacks, "Stops Sun 27 Dec" and "Short
   * 5,200", or "Covers next charge" (lib/shop-stop, as the shop window). A
   * locked shop says what it owes.
   */
  cover: { text: string; tone: Tone; under?: string } | null;
  /** Wallet as a share of the plan price, 0 to 1, for the bar. */
  share: number;
}

const iqd = (n: number) => `${formatCount(Math.round(n))} IQD`;

/** How long a lock has held: "today", "1 day", "12 days". Whole days, as staff count them on a call. */
function heldFor(since: string, now: Date, ar: boolean): string {
  const days = Math.floor((now.getTime() - new Date(since).getTime()) / 86_400_000);
  if (ar) return days <= 0 ? "اليوم" : daysAr(days);
  return days <= 0 ? "today" : days === 1 ? "1 day" : `${days} days`;
}

/** The stop day, or that the wallet covers the next charge; null for a shop with no day to name. */
function stopCover(stop: ShopStop, lang: ConsoleLang): ShopFacts["cover"] {
  const words = stopWords(stop, lang);
  if (!words) return null;
  return { text: words.text, tone: stop.kind === "covers" ? "green" : stopTone(stop), ...(words.under && { under: words.under }) };
}

/** Today's wallet beside the price: for a locked shop, and where the stop day could not be read. */
function walletCover(shop: DeskShop, w: (en: string, ar: string) => string): ShopFacts["cover"] {
  const short = formatCount(Math.round(shop.short_iqd));
  if (shop.state === "unpaid_locked" || shop.state === "trial_unpaid") {
    return shop.short_iqd > 0
      ? { text: w(`Short ${short}`, `ناقص ${short}`), tone: "red" }
      : { text: w("Wallet has it, not paid yet", "المحفظة بيها، بس بعده ما اندفع"), tone: "amber" };
  }
  if (shop.state === "renewal_off") return { text: w("Will not be charged", "ما راح ينسحب"), tone: "amber" };
  const covers = coversNextCharge(shop);
  if (covers === null) return null;
  if (!covers) return { text: w(`Short ${short}`, `ناقص ${short}`), tone: shop.state === "renew_short" ? "red" : "amber" };
  // The fees until the charge are not known here, so nothing is promised past today.
  return shop.stop_facts === null
    ? { text: w("Wallet has it today", "المحفظة بيها اليوم"), tone: "plain" }
    : { text: w("Covers next charge", "تغطي السحب الجاي"), tone: "green" };
}

/** What the sheet row and the card both say of a shop, so the two looks cannot differ. */
export function shopFacts(shop: DeskShop, now: Date = new Date(), lang: ConsoleLang = "en"): ShopFacts {
  const ar = lang === "ar";
  const w = (en: string, arabic: string) => (ar ? arabic : en);
  const locked = shop.state === "unpaid_locked" || shop.state === "trial_unpaid";
  const onTrial = shop.state === "trial" || shop.state === "trial_ending";
  const stop = deskStop(shop, now);

  const clock: ShopFacts["clock"] = locked
    ? { label: w("Locked for", "مقفول من"), value: shop.lock_since ? heldFor(shop.lock_since, now, ar) : "—", tone: "red" }
    : onTrial
      ? {
          label: w("Trial ends", "التجربة تخلص"),
          value: shop.trial_ends_at ? formatUntilDay(shop.trial_ends_at, now, lang) : w("no end date", "بلا تاريخ نهاية"),
          tone: shop.state === "trial_ending" ? "amber" : "plain",
        }
      : shop.state === "renewal_off"
        ? { label: w("Month ends", "الشهر يخلص"), value: shop.renews_at ? formatUntilDay(shop.renews_at, now, lang) : "—", tone: "amber" }
        : shop.state === "left" || shop.state === "on_hold" || shop.state === "internal"
          ? { label: w("Since", "من"), value: formatDay(shop.created_at, now, lang), tone: "plain" }
          : {
              label: w("Renews", "يتجدد"),
              value: shop.renews_at ? formatUntilDay(shop.renews_at, now, lang) : "—",
              tone: shop.state === "renew_short" ? "amber" : "plain",
            };

  const charge: ShopFacts["charge"] =
    shop.state === "internal" || shop.state === "left"
      ? { label: w("Plan price", "سعر الباقة"), value: "—" }
      : {
          label: locked ? w("Owes", "عليه") : onTrial ? w("First month", "أول شهر") : w("Next charge", "السحب الجاي"),
          value: iqd(stop.kind === "none" ? shop.plan_price_iqd : stop.charge),
        };

  const share = shop.plan_price_iqd > 0 ? Math.max(0, Math.min(1, shop.wallet_iqd / shop.plan_price_iqd)) : 1;
  return { clock, charge, cover: stopCover(stop, lang) ?? walletCover(shop, w), share };
}

/** "today", "yesterday", "9 days ago": whole days, as staff say it on a call. */
export function daysAgo(value: string, now: Date = new Date(), lang: ConsoleLang = "en"): string {
  const days = Math.floor((now.getTime() - new Date(value).getTime()) / 86_400_000);
  if (lang === "ar") return days <= 0 ? "اليوم" : days === 1 ? "البارحة" : `قبل ${daysAr(days)}`;
  return days <= 0 ? "today" : days === 1 ? "yesterday" : `${formatCount(days)} days ago`;
}

/** A day without its weekday, "30 Nov": for the card's narrow lines, where the whole date is in the tooltip. */
export function shortDay(value: string, now: Date = new Date(), lang: ConsoleLang = "en"): string {
  return formatDay(value, now, lang).split(" ").slice(1).join(" ");
}

/** formatWhen with the weekday left out once the time has become a day: "2 h ago", "21 Dec". */
function shortWhen(value: string, now: Date, lang: ConsoleLang): string {
  const when = formatWhen(value, now, lang);
  return when === formatDay(value, now, lang) ? shortDay(value, now, lang) : when;
}

const many = (n: number, one: string, more: string) => `${formatCount(n)} ${n === 1 ? one : more}`;

/** Iraqi counting: "منتج واحد"، "منتجين"، "3 منتجات"، "11 منتج". */
function manyAr(n: number, word: { one: string; two: string; few: string }): string {
  if (n === 1) return `${word.one} واحد`;
  if (n === 2) return word.two;
  if (n >= 3 && n <= 10) return `${formatCount(n)} ${word.few}`;
  return `${formatCount(n)} ${word.one}`;
}
const PRODUCTS_AR = { one: "منتج", two: "منتجين", few: "منتجات" };
const PEOPLE_AR = { one: "شخص", two: "شخصين", few: "أشخاص" };
const ORDERS_AR = { one: "طلب", two: "طلبين", few: "طلبات" };

/**
 * How far the shop got with its setup: what tells a shop worth a call from one
 * that never started. Only the gap, no products, is marked.
 */
export function setupLine(shop: DeskShop, lang: ConsoleLang = "en"): { products: { text: string; tone: Tone }; people: string } {
  if (lang === "ar") {
    return {
      products: shop.products > 0 ? { text: manyAr(shop.products, PRODUCTS_AR), tone: "plain" } : { text: "ماكو منتجات بعد", tone: "amber" },
      people: manyAr(shop.team_members, PEOPLE_AR),
    };
  }
  return {
    products: shop.products > 0 ? { text: many(shop.products, "product", "products"), tone: "plain" } : { text: "No products yet", tone: "amber" },
    people: many(shop.team_members, "person", "people"),
  };
}

/** The orders column's two quiet lines: when the last order came, and every order ever. */
export function orderLines(shop: DeskShop, now: Date = new Date(), lang: ConsoleLang = "en"): { last: string; ever: string } {
  if (lang === "ar") {
    return {
      last: shop.last_order_at ? `آخر طلب ${daysAgo(shop.last_order_at, now, lang)}` : "ماكو طلب بعد",
      ever: `${formatCount(shop.orders_total)} من البداية`,
    };
  }
  return {
    last: shop.last_order_at ? `Last ${daysAgo(shop.last_order_at, now)}` : "No order yet",
    ever: `${formatCount(shop.orders_total)} ever`,
  };
}

/**
 * What a locked shop may still sell before it stops: short for the orders
 * column, whole for its tooltip. Only a shop that stopped is marked. After an
 * ended trial the orders left are for the store, the till and the orders the
 * shop types in; an unpaid month limits the store alone.
 */
export function storeLine(shop: DeskShop, lang: ConsoleLang = "en"): { short: string; full: string; tone: Tone } | null {
  if (shop.lock_orders_left === null) return null;
  const everyOrder = shop.state === "trial_unpaid";
  if (lang === "ar") {
    if (everyOrder) {
      return shop.lock_orders_left > 0
        ? {
            short: `الطلبات: باقي ${formatCount(shop.lock_orders_left)}`,
            full: `التجربة خلصت: ياخذ ${manyAr(shop.lock_orders_left, ORDERS_AR)} بعد من المتجر أو الكاشير أو اللي يكتبها، وبعدين يوكف`,
            tone: "plain",
          }
        : { short: "الطلبات واكفة", full: "التجربة خلصت وطلباتها خلصت: ما ياخذ طلبات جديدة لحد ما يدفع", tone: "red" };
    }
    return shop.lock_orders_left > 0
      ? {
          short: `المتجر: باقي ${formatCount(shop.lock_orders_left)}`,
          full: `المتجر المقفول ياخذ ${manyAr(shop.lock_orders_left, ORDERS_AR)} بعد، وبعدين يوكف`,
          tone: "plain",
        }
      : { short: "المتجر واكف", full: "المتجر المقفول وكف ياخذ طلبات", tone: "red" };
  }
  if (everyOrder) {
    return shop.lock_orders_left > 0
      ? {
          short: `Orders: ${formatCount(shop.lock_orders_left)} left`,
          full: `The trial ended: it takes ${many(shop.lock_orders_left, "more order", "more orders")} from the store, the till or typed in, then stops`,
          tone: "plain",
        }
      : { short: "Orders stopped", full: "The trial ended and its orders are used: no new orders until it pays", tone: "red" };
  }
  return shop.lock_orders_left > 0
    ? {
        short: `Store: ${formatCount(shop.lock_orders_left)} left`,
        full: `The locked store takes ${many(shop.lock_orders_left, "more order", "more orders")}, then stops`,
        tone: "plain",
      }
    : { short: "Store stopped", full: "The locked store stopped taking orders", tone: "red" };
}

/** When anyone of the shop last signed in. A week away is amber, never is red. */
export function lastSeen(shop: DeskShop, now: Date = new Date(), lang: ConsoleLang = "en"): { text: string; tone: Tone } {
  const ar = lang === "ar";
  if (!shop.last_seen_at) return { text: ar ? "ما دخل أبد" : "Never signed in", tone: "red" };
  const quiet = now.getTime() - new Date(shop.last_seen_at).getTime() > 7 * 86_400_000;
  const when = daysAgo(shop.last_seen_at, now, lang);
  return { text: ar ? `دخل ${when}` : `Signed in ${when}`, tone: quiet ? "amber" : "plain" };
}

export const TEXT_TONE: Readonly<Record<Tone, string>> = {
  red: "text-red-700 dark:text-red-400",
  amber: "text-amber-700 dark:text-amber-400",
  green: "text-emerald-700 dark:text-emerald-400",
  plain: "text-foreground",
};

/** How a call ended, in the support desk's own words. An outcome it does not know is said as stored. */
export function outcomeWords(outcome: string, lang: ConsoleLang): string {
  const known = ((lang === "ar" ? CALL_OUTCOME_LABELS_AR : CALL_OUTCOME_LABELS) as Readonly<Record<string, string | undefined>>)[outcome];
  return (known ?? outcome.replaceAll("_", " ")).toLowerCase();
}

/** "Called 2 h ago · no answer" by the shop's own staff member, "Karrar called ..." by anyone else, "Nobody called yet". */
export function ownerLine(shop: DeskShop, now: Date = new Date(), lang: ConsoleLang = "en"): { owner: string; call: string } {
  const call = shop.last_call;
  if (lang === "ar") {
    const callerAr = call && call.by !== shop.owner_name ? `اتصل ${call.by}` : "اتصلنا";
    return {
      owner: shop.owner_name ?? "ماكو مسؤول بعد",
      call: call ? `${callerAr} ${shortWhen(call.at, now, lang)} · ${outcomeWords(call.outcome, lang)}` : "محد اتصل بعد",
    };
  }
  const caller = call && call.by !== shop.owner_name ? `${call.by} called` : "Called";
  return {
    owner: shop.owner_name ?? "No owner yet",
    call: call ? `${caller} ${shortWhen(call.at, now, lang)} · ${outcomeWords(call.outcome, lang)}` : "Nobody called yet",
  };
}
