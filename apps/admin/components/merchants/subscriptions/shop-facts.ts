import { formatCount, formatDay, formatUntilDay, formatWhen } from "@/lib/format";
import { coversNextCharge, type DeskShop } from "@/lib/subscription-desk";

type Tone = "red" | "amber" | "green" | "plain";

export interface ShopFacts {
  /** The state's clock: "Renews" / "in 19 days", "Locked" / "3 days ago". */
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

export const TEXT_TONE: Readonly<Record<Tone, string>> = {
  red: "text-red-700 dark:text-red-400",
  amber: "text-amber-700 dark:text-amber-400",
  green: "text-emerald-700 dark:text-emerald-400",
  plain: "text-foreground",
};

/** "Noor · 2 h ago", "nobody yet". */
export function ownerLine(shop: DeskShop, now: Date = new Date()): { owner: string; call: string } {
  return {
    owner: shop.owner_name ?? "No owner yet",
    call: shop.last_call ? `${shop.last_call.by} called ${formatWhen(shop.last_call.at, now)}` : "Nobody called yet",
  };
}
