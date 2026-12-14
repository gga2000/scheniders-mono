import { formatCount, formatDay, formatUntilDay, formatWhen } from "@/lib/format";
import { coversNextCharge, type DeskShop } from "@/lib/subscription-desk";
import { CALL_OUTCOME_LABELS } from "@/lib/support";

type Tone = "red" | "amber" | "green" | "plain";

export interface ShopFacts {
  /** The state's clock: "Renews" / "in 19 days", "Locked for" / "3 days". */
  clock: { label: string; value: string; tone: Tone };
  /** What the next month costs, or what the shop owes. */
  charge: { label: string; value: string };
  /** Whether the wallet pays it: "Covers next charge", "Short 21,300". */
  cover: { text: string; tone: Tone } | null;
  /** Wallet as a share of the plan price, 0 to 1, for the bar. */
  share: number;
}

const iqd = (n: number) => `${formatCount(Math.round(n))} IQD`;

/** How long a lock has held: "today", "1 day", "12 days". Whole days, as staff count them on a call. */
function heldFor(since: string, now: Date): string {
  const days = Math.floor((now.getTime() - new Date(since).getTime()) / 86_400_000);
  return days <= 0 ? "today" : days === 1 ? "1 day" : `${days} days`;
}

/** What the sheet row and the card both say of a shop, so the two looks cannot differ. */
export function shopFacts(shop: DeskShop, now: Date = new Date()): ShopFacts {
  const locked = shop.state === "unpaid_locked" || shop.state === "trial_unpaid";
  const onTrial = shop.state === "trial" || shop.state === "trial_ending";
  const covers = coversNextCharge(shop);

  const clock: ShopFacts["clock"] = locked
    ? { label: "Locked for", value: shop.lock_since ? heldFor(shop.lock_since, now) : "—", tone: "red" }
    : onTrial
      ? {
          label: "Trial ends",
          value: shop.trial_ends_at ? formatUntilDay(shop.trial_ends_at, now) : "no end date",
          tone: shop.state === "trial_ending" ? "amber" : "plain",
        }
      : shop.state === "renewal_off"
        ? { label: "Month ends", value: shop.renews_at ? formatUntilDay(shop.renews_at, now) : "—", tone: "amber" }
        : shop.state === "left" || shop.state === "on_hold" || shop.state === "internal"
          ? { label: "Since", value: formatDay(shop.created_at, now), tone: "plain" }
          : {
              label: "Renews",
              value: shop.renews_at ? formatUntilDay(shop.renews_at, now) : "—",
              tone: shop.state === "renew_short" ? "amber" : "plain",
            };

  const charge: ShopFacts["charge"] =
    shop.state === "internal" || shop.state === "left"
      ? { label: "Plan price", value: "—" }
      : { label: locked ? "Owes" : onTrial ? "First month" : "Next charge", value: iqd(shop.plan_price_iqd) };

  const cover: ShopFacts["cover"] = locked
    ? shop.short_iqd > 0
      ? { text: `Short ${formatCount(Math.round(shop.short_iqd))}`, tone: "red" }
      : { text: "Wallet has it, not paid yet", tone: "amber" }
    : covers === null
      ? shop.state === "renewal_off"
        ? { text: "Will not be charged", tone: "amber" }
        : null
      : covers
        ? { text: "Covers next charge", tone: "green" }
        : { text: `Short ${formatCount(Math.round(shop.short_iqd))}`, tone: shop.state === "renew_short" ? "red" : "amber" };

  const share = shop.plan_price_iqd > 0 ? Math.max(0, Math.min(1, shop.wallet_iqd / shop.plan_price_iqd)) : 1;
  return { clock, charge, cover, share };
}

/** "today", "yesterday", "9 days ago": whole days, as staff say it on a call. */
export function daysAgo(value: string, now: Date = new Date()): string {
  const days = Math.floor((now.getTime() - new Date(value).getTime()) / 86_400_000);
  return days <= 0 ? "today" : days === 1 ? "yesterday" : `${formatCount(days)} days ago`;
}

const many = (n: number, one: string, more: string) => `${formatCount(n)} ${n === 1 ? one : more}`;

/**
 * How far the shop got with its setup: what tells a shop worth a call from one
 * that never started. Only the gap, no products, is marked.
 */
export function setupLine(shop: DeskShop): { products: { text: string; tone: Tone }; people: string } {
  return {
    products: shop.products > 0 ? { text: many(shop.products, "product", "products"), tone: "plain" } : { text: "No products yet", tone: "amber" },
    people: many(shop.team_members, "person", "people"),
  };
}

/** The orders column's two quiet lines: when the last order came, and every order ever. */
export function orderLines(shop: DeskShop, now: Date = new Date()): { last: string; ever: string } {
  return {
    last: shop.last_order_at ? `Last ${daysAgo(shop.last_order_at, now)}` : "No order yet",
    ever: `${formatCount(shop.orders_total)} ever`,
  };
}

/**
 * What a locked shop's store may still sell before it stops: short for the
 * orders column, whole for its tooltip. Only a store that stopped is marked.
 */
export function storeLine(shop: DeskShop): { short: string; full: string; tone: Tone } | null {
  if (shop.lock_orders_left === null) return null;
  return shop.lock_orders_left > 0
    ? {
        short: `Store: ${formatCount(shop.lock_orders_left)} left`,
        full: `The locked store takes ${many(shop.lock_orders_left, "more order", "more orders")}, then stops`,
        tone: "plain",
      }
    : { short: "Store stopped", full: "The locked store stopped taking orders", tone: "red" };
}

/** When anyone of the shop last signed in. A week away is amber, never is red. */
export function lastSeen(shop: DeskShop, now: Date = new Date()): { text: string; tone: Tone } {
  if (!shop.last_seen_at) return { text: "Never signed in", tone: "red" };
  const quiet = now.getTime() - new Date(shop.last_seen_at).getTime() > 7 * 86_400_000;
  return { text: `Signed in ${daysAgo(shop.last_seen_at, now)}`, tone: quiet ? "amber" : "plain" };
}

export const TEXT_TONE: Readonly<Record<Tone, string>> = {
  red: "text-red-700 dark:text-red-400",
  amber: "text-amber-700 dark:text-amber-400",
  green: "text-emerald-700 dark:text-emerald-400",
  plain: "text-foreground",
};

/** How a call ended, in the support desk's own words. An outcome it does not know is said as stored. */
function outcomeWords(outcome: string): string {
  const known = (CALL_OUTCOME_LABELS as Readonly<Record<string, string | undefined>>)[outcome];
  return (known ?? outcome.replaceAll("_", " ")).toLowerCase();
}

/** "Called 2 h ago · no answer" by the shop's own staff member, "Karrar called ..." by anyone else, "Nobody called yet". */
export function ownerLine(shop: DeskShop, now: Date = new Date()): { owner: string; call: string } {
  const call = shop.last_call;
  const caller = call && call.by !== shop.owner_name ? `${call.by} called` : "Called";
  return {
    owner: shop.owner_name ?? "No owner yet",
    call: call ? `${caller} ${formatWhen(call.at, now)} · ${outcomeWords(call.outcome)}` : "Nobody called yet",
  };
}
