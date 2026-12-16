import { arabicDay, arabicDays } from "@scheniders/shared/trial-report";
import { dayOf } from "@/lib/baghdad-day";
import { formatCount } from "@/lib/format";
import type { ConsoleLang } from "@/lib/console-lang";

/**
 * Free days written in the ledger as gift rows (money desk g3, g4): what the
 * console calls each kind, and the line the shop reads. No runtime imports
 * beyond plain helpers, so the shop timeline (server) and the Give tab
 * (browser) word a gift the same way.
 */

/** The four staff steps that give free days, as wallet_transactions.gift_kind names them. */
export const GIFT_KINDS = ["trial_days", "month_days", "free_unlock", "paid_month"] as const;
export type GiftKind = (typeof GIFT_KINDS)[number];

/** "7 days", "1 day". */
function days(n: number): string {
  return `${formatCount(n)} ${n === 1 ? "day" : "days"}`;
}

/** What a gift gave, in the console's words: "7 free trial days". */
export function giftWhat(kind: GiftKind, n: number, lang: ConsoleLang = "en"): string {
  if (lang === "ar") {
    switch (kind) {
      case "trial_days":
        return `${arabicDays(n)} تجربة مجانية`;
      case "month_days":
        return `${arabicDays(n)} مجانية هذا الشهر`;
      case "free_unlock":
        return `انفتح ببلاش لمدة ${arabicDays(n)}`;
      case "paid_month":
        return `التجربة صارت ${arabicDays(n)} مدفوعة ببلاش`;
    }
  }
  switch (kind) {
    case "trial_days":
      return `${formatCount(n)} free trial ${n === 1 ? "day" : "days"}`;
    case "month_days":
      return `${formatCount(n)} free ${n === 1 ? "day" : "days"} this month`;
    case "free_unlock":
      return `unlocked free for ${days(n)}`;
    case "paid_month":
      return `trial turned into ${formatCount(n)} free paid ${n === 1 ? "day" : "days"}`;
  }
}

/** A gift row's title on the shop's timeline: "Gift: 7 free trial days, worth 2,100". */
export function giftTitle(kind: GiftKind, n: number, worthIqd: number): string {
  return `Gift: ${giftWhat(kind, n)}, worth ${formatCount(worthIqd)}`;
}

/**
 * What the shop reads for a gift (Billing and the wallet in the merchant app,
 * apps/platform billing.tx.gift): "هدية من فيرمي: 7 أيام مجاناً بقيمة 2,100
 * د.ع، لغاية 6 كانون الأول". Never the staff reason. Days are counted as
 * Iraqis say them (يوم واحد, يومين, 3 أيام, 11 يوم); the end is its Baghdad
 * day. A gift worth nothing (no plan price) leaves the worth out, as the shop's
 * line does.
 */
export function giftShopLine(n: number, until: string | Date, worthIqd: number): string {
  const worth = worthIqd > 0 ? ` بقيمة ${formatCount(worthIqd)} د.ع` : "";
  return `هدية من فيرمي: ${arabicDays(n)} مجاناً${worth}، لغاية ${arabicDay(dayOf(until))}`;
}
