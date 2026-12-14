import type { ShopStatusLine } from "@/lib/shop-status";
import type { SubscriptionState } from "@/lib/subscription-desk";

export type VerdictTone = "red" | "amber" | "green" | "grey";

/** Money states that ask staff to do something before a date. */
const WATCH: ReadonlySet<SubscriptionState> = new Set(["renew_short", "trial_ending", "renewal_off"]);
const STUCK: ReadonlySet<SubscriptionState> = new Set(["unpaid_locked", "trial_unpaid"]);

/**
 * The colour of the window's top band. Red: the shop is locked. Amber: a date
 * is coming that needs a step (trial ending, wallet short, renewal off) or
 * the shop is paused. Green: paying with nothing due. Grey: nothing is billed.
 * The words in the band are the shop page's own (shopStatusLine); the desk's
 * money state only sharpens the colour, so a paying shop whose wallet cannot
 * pay the next month is amber here as it is in Subscriptions.
 */
export function verdictTone(line: ShopStatusLine, state: SubscriptionState | null): VerdictTone {
  if (line.tone === "locked" || (state && STUCK.has(state))) return "red";
  if (line.tone === "trial" || line.tone === "paused" || (state && WATCH.has(state))) return "amber";
  if (line.tone === "paying") return "green";
  return "grey";
}

export const VERDICT_BAND: Readonly<Record<VerdictTone, { band: string; tile: string; ink: string }>> = {
  red: {
    band: "bg-red-50 border-red-200 dark:bg-red-400/10 dark:border-red-400/25",
    tile: "bg-red-100 text-red-700 dark:bg-red-400/20 dark:text-red-300",
    ink: "text-red-900 dark:text-red-200",
  },
  amber: {
    band: "bg-amber-50 border-amber-200 dark:bg-amber-400/10 dark:border-amber-400/25",
    tile: "bg-amber-100 text-amber-800 dark:bg-amber-400/20 dark:text-amber-300",
    ink: "text-amber-950 dark:text-amber-100",
  },
  green: {
    band: "bg-emerald-50 border-emerald-200 dark:bg-emerald-400/10 dark:border-emerald-400/25",
    tile: "bg-emerald-100 text-emerald-700 dark:bg-emerald-400/20 dark:text-emerald-300",
    ink: "text-emerald-950 dark:text-emerald-100",
  },
  grey: {
    band: "bg-[var(--background-soft)] border-[var(--card-border)]",
    tile: "bg-foreground/[0.06] text-foreground/80",
    ink: "text-foreground",
  },
};

/** What the wallet lacks for the next charge; 0 when it pays it, or nothing is charged. */
export function shortFor(walletIqd: number, priceIqd: number): number {
  return priceIqd > 0 ? Math.max(0, Math.round(priceIqd - walletIqd)) : 0;
}

/** The wallet as a share of the next charge, 0 to 1, for the cover bar. */
export function coverShare(walletIqd: number, priceIqd: number): number {
  return priceIqd > 0 ? Math.max(0, Math.min(1, walletIqd / priceIqd)) : 1;
}
