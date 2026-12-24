/*
 * Shops at risk as a call list (Ali's pick, idea d2): why each shop is on the
 * list, how risky it is, the WhatsApp text that fits, and who rang it today.
 * The route scores with it and the page words it, in both languages.
 */
import { lockedBecause, type ListBillingLock } from "@/lib/billing-lock-label";
import type { ConsoleLang } from "@/lib/console-lang";
import { formatIQD } from "@/lib/format";
import { ownerWhatsAppNumber, whatsAppChatLink } from "@/lib/owner-whatsapp";
import { fillStaffText, helloLine, staffTextBody, type StaffTextKey, type StaffTextOverrides } from "@/lib/staff-texts";
import type { CallOutcome } from "@/lib/support";

/** The page's read (GET /api/health); a logged call reads it again. */
export const HEALTH_KEY = ["admin", "health"] as const;

/** Why a shop is at risk, and the points each reason adds. */
export const RISK_POINTS = {
  wallet_low: 3,
  no_orders: 2,
  on_hold: 2,
  locked_trial: 3,
  locked_unpaid: 3,
} as const;
export type RiskReason = keyof typeof RISK_POINTS;

/** A shop is listed from this many points. */
export const RISK_LISTED_FROM = 3;
/** And its bar is red from this many. */
export const RISK_RED_FROM = 7;

/** Today's last call on the shop, by anyone on staff. */
export interface CallToday {
  by: string;
  at: string;
  outcome: CallOutcome;
}

export interface ShopAtRisk {
  tenant_id: string;
  display_id: number | null;
  business_name: string;
  plan: string;
  risk_score: number;
  reasons: RiskReason[];
  balance_iqd: number;
  threshold_iqd: number;
  /** The owner's phone as the shop keeps it, or null when it has none. */
  owner_phone: string | null;
  /** Null: nobody has logged a call on this shop today, on the Baghdad day. */
  called_today: CallToday | null;
}

export interface RiskFacts {
  status: string;
  wallet: { balance_iqd: number; threshold_iqd: number } | undefined;
  /** Real orders in the 30 Baghdad days that end today, 0 for none. */
  orders: number;
  lock: ListBillingLock["reason"] | undefined;
}

/** The reasons a shop is at risk, in the order staff read them. */
export function riskReasons({ status, wallet, orders, lock }: RiskFacts): RiskReason[] {
  const reasons: RiskReason[] = [];
  if (wallet && wallet.balance_iqd < wallet.threshold_iqd) reasons.push("wallet_low");
  if (orders === 0) reasons.push("no_orders");
  if (status === "suspended") reasons.push("on_hold");
  if (lock) reasons.push(lock === "trial_ended" ? "locked_trial" : "locked_unpaid");
  return reasons;
}

export function riskScore(reasons: readonly RiskReason[]): number {
  return reasons.reduce((sum, reason) => sum + RISK_POINTS[reason], 0);
}

/** A reason in the Merchants page's words, with this wallet's own alert amount. */
export function riskReasonWords(reason: RiskReason, thresholdIqd: number, lang: ConsoleLang): string {
  const ar = lang === "ar";
  switch (reason) {
    case "wallet_low":
      return ar ? `المحفظة أقل من ${formatIQD(thresholdIqd)}` : `Wallet under ${formatIQD(thresholdIqd)}`;
    case "no_orders":
      return ar ? "ماكو طلبات من 30 يوم" : "No orders in 30 days";
    case "on_hold":
      return ar ? "موقوف" : "On hold";
    case "locked_trial":
      return lockedBecause("trial_ended", "", lang);
    case "locked_unpaid":
      return lockedBecause("unpaid", "", lang);
  }
}

/**
 * The WhatsApp text for a shop: one message, for the thing that must be
 * settled first. A held shop is not asked to pay, because paying does not lift
 * a hold. A shop with no orders is asked how we can help before its wallet is
 * mentioned: asking for money from a shop that sells nothing loses it.
 */
export function riskTextKey(shop: Pick<ShopAtRisk, "reasons" | "balance_iqd">): StaffTextKey {
  const has = (reason: RiskReason) => shop.reasons.includes(reason);
  if (has("on_hold")) return "risk.on_hold";
  if (has("locked_trial")) return "subscription.trial_unpaid";
  if (has("locked_unpaid")) return "risk.locked_unpaid";
  if (has("no_orders")) return "risk.no_orders";
  return shop.balance_iqd > 0 ? "risk.wallet_low" : "risk.wallet_empty";
}

/** The message as the owner will read it. */
export function riskMessage(
  shop: Pick<ShopAtRisk, "reasons" | "balance_iqd" | "threshold_iqd" | "business_name">,
  overrides: StaffTextOverrides = {},
): string {
  const iqd = (n: number) => `${Math.round(n).toLocaleString("en-US")} د.ع`;
  return fillStaffText(staffTextBody(riskTextKey(shop), overrides), {
    hello: helloLine(shop.business_name),
    balance: iqd(shop.balance_iqd),
    alert_amount: iqd(shop.threshold_iqd),
  });
}

/** How staff reach the owner: a number to dial and a chat with the message written. Null where there is none. */
export function riskContact(shop: ShopAtRisk, overrides: StaffTextOverrides = {}) {
  const mobile = ownerWhatsAppNumber(shop.owner_phone);
  return {
    // A landline still rings; only WhatsApp needs an Iraqi mobile.
    tel: mobile ? `tel:+${mobile}` : shop.owner_phone ? `tel:${shop.owner_phone.replace(/\s+/g, "")}` : null,
    whatsapp: mobile ? whatsAppChatLink(mobile, riskMessage(shop, overrides)) : null,
  };
}

/**
 * The list as someone works down it: the shops nobody rang today first, worst
 * first, so the next one to ring is always on top; the ones rung today under
 * them. `open` holds the shops whose call form is open, each with whether it
 * stood among the called ones when it was opened: it stays there, so neither
 * the press nor a teammate's call moves the row from under the person typing.
 */
export function callOrder<S extends Pick<ShopAtRisk, "tenant_id" | "called_today">>(
  shops: readonly S[],
  open: ReadonlyMap<string, boolean>,
): { toCall: S[]; called: S[] } {
  const sunk = (shop: S) => open.get(shop.tenant_id) ?? shop.called_today !== null;
  return { toCall: shops.filter((shop) => !sunk(shop)), called: shops.filter(sunk) };
}
