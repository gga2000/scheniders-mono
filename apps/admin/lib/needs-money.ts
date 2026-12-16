import { z } from "zod";
import { arabicDay, arabicDays } from "@scheniders/shared/trial-report";
import { dayOf } from "@/lib/baghdad-day";
import { formatCount, formatDateKey } from "@/lib/format";
import { lockReasonWords } from "@/lib/billing-lock-label";
import { staffRequestIdSchema } from "@/lib/staff-reason";
import type { ConsoleLang } from "@/lib/console-lang";

/**
 * Needs money on the money desk (Ali's yes 29 Nov, n1, n2): shops that are
 * locked, in debt, renewing short or about two days from an empty wallet,
 * most urgent first (admin_shops_needing_money, 20261129230113), and the
 * Iraqi Arabic WhatsApp reminder staff send from a row. A shop on hold,
 * paused or cancelled is listed only for debt it still owes (20261129235112).
 */

export const NEEDS_MONEY_KEY = ["admin", "money-desk", "needs-money"] as const;

/** Why a shop is listed, most urgent first: the order the database ranks and lists them in. */
export const NEEDS_MONEY_REASONS = ["locked", "debt", "renewing_short", "running_low"] as const;
export type NeedsMoneyReason = (typeof NEEDS_MONEY_REASONS)[number];

/** Each reason as a choice above the reminder, in the console's words. */
export const NEEDS_MONEY_REASON_LABELS: Record<NeedsMoneyReason, string> = {
  locked: "Locked",
  debt: "In debt",
  renewing_short: "Renewing short",
  running_low: "Running low",
};

/** The same choices in Arabic, for the pages that offer it. */
export const NEEDS_MONEY_REASON_LABELS_AR: Record<NeedsMoneyReason, string> = {
  locked: "مقفول",
  debt: "عليه دين",
  renewing_short: "التجديد ناقص",
  running_low: "المحفظة دتخلص",
};

/** A reminder's reason on the shop's timeline: "Sent a payment reminder on WhatsApp: wallet below zero". */
export const REMINDER_REASON_WORDS: Record<NeedsMoneyReason, string> = {
  locked: "shop locked",
  debt: "wallet below zero",
  renewing_short: "not enough for the renewal",
  running_low: "wallet about to run out",
};

const sinceSchema = z.string().nullable();

/** One shop as admin_shops_needing_money returns it. */
export const needsMoneyRowSchema = z.object({
  tenant_id: z.string(),
  display_id: z.number().nullable(),
  business_name: z.string().nullable(),
  contact_phone: z.string().nullable(),
  status: z.string(),
  plan: z.string().nullable(),
  price_iqd: z.number(),
  balance_iqd: z.number(),
  owed_iqd: z.number(),
  short_iqd: z.number().nullable(),
  daily_spend_iqd: z.number(),
  renews_at: sinceSchema,
  renewal_off: z.boolean(),
  on_trial: z.boolean(),
  lock_reason: z.string().nullable(),
  lock_since: sinceSchema,
  reasons: z.array(z.enum(NEEDS_MONEY_REASONS)).min(1),
  debt_since: sinceSchema,
  pending_receipt_iqd: z.number().nullable(),
  last_topup: z.object({ at: z.string(), amount_iqd: z.number() }).nullable(),
  last_reminder: z
    .object({ at: z.string(), admin_user_id: z.string().nullable(), actor_email: z.string().nullable() })
    .nullable(),
});
export type NeedsMoneyRow = z.infer<typeof needsMoneyRowSchema>;

export const needsMoneyAnswerSchema = z.object({ checked_at: z.string(), shops: z.array(needsMoneyRowSchema) });

/** What GET /api/money-desk/needs-money answers: each last reminder names who sent it. */
export const needsMoneyShopSchema = needsMoneyRowSchema.extend({
  last_reminder: z.object({ at: z.string(), by: z.string() }).nullable(),
});
export type NeedsMoneyShop = z.infer<typeof needsMoneyShopSchema>;
export const needsMoneyListSchema = z.object({ checked_at: z.string(), shops: z.array(needsMoneyShopSchema) });

/** What POST /api/money-desk/reminder takes: the shop, the reason the message was for, the press's id. */
export const moneyReminderSchema = z.object({
  tenant_id: z.string().uuid(),
  reason: z.enum(NEEDS_MONEY_REASONS),
  request_id: staffRequestIdSchema,
});

const STOPPED_STATUS_WORDS: Record<string, string> = {
  suspended: "On hold",
  limited: "Paused",
  cancelled: "Cancelled",
};

const STOPPED_STATUS_WORDS_AR: Record<string, string> = {
  suspended: "موقوف",
  limited: "متوقف مؤقتاً",
  cancelled: "طلع",
};

/**
 * The tag a row carries when its shop is not on trial or paying: "On hold",
 * "Paused" or "Cancelled". Such a shop is listed only because it owes money,
 * and staff should see at once that it is not running. Null for a shop that
 * is on trial or paying.
 */
export function stoppedStatusWord(status: string, lang: ConsoleLang = "en"): string | null {
  if (status === "trial" || status === "active") return null;
  return (lang === "ar" ? STOPPED_STATUS_WORDS_AR : STOPPED_STATUS_WORDS)[status] ?? status.replace(/_/g, " ");
}

/** "27 Nov", the Baghdad day of a time. */
function shortDay(at: string, lang: ConsoleLang = "en"): string {
  return formatDateKey(dayOf(at), false, lang);
}

/** Why a lock holds, as the chip says it: "trial ended", "month unpaid". */
function lockWords(code: string | null): string | null {
  if (code === "trial_ended") return "trial ended";
  if (code === "unpaid") return "month unpaid";
  return code ? lockReasonWords(code).toLowerCase() : null;
}

/** About how many days of spending the wallet holds, counted up: 0 is empty. */
export function daysLeft(row: Pick<NeedsMoneyRow, "balance_iqd" | "daily_spend_iqd">): number {
  return row.daily_spend_iqd > 0 ? Math.max(0, Math.ceil(row.balance_iqd / row.daily_spend_iqd)) : 0;
}

/** One reason a shop is listed, in Arabic: "مقفول من 27 تشرين الثاني (التجربة خلصت)". */
function needsMoneyChipAr(row: NeedsMoneyShop, reason: NeedsMoneyReason): string {
  switch (reason) {
    case "locked": {
      const since = row.lock_since ? ` من ${shortDay(row.lock_since, "ar")}` : "";
      const why = row.lock_reason ? lockReasonWords(row.lock_reason, "ar") : null;
      return `مقفول${since}${why ? ` (${why})` : ""}`;
    }
    case "debt":
      return `عليه ${formatCount(row.owed_iqd)}${row.debt_since ? ` من ${shortDay(row.debt_since, "ar")}` : ""}`;
    case "renewing_short": {
      const ends = row.renews_at ? ` ${shortDay(row.renews_at, "ar")}` : " قريب";
      const needs = `، يحتاج ${formatCount(row.short_iqd ?? row.price_iqd)}`;
      return `${row.on_trial ? "تنتهي التجربة" : "يتجدد"}${ends}${needs}`;
    }
    case "running_low": {
      const left = daysLeft(row);
      if (left === 0) return "المحفظة فارغة";
      return `تخلص بعد ${arabicDays(left)} تقريباً`;
    }
  }
}

/** One reason a shop is listed, in the console's words, in the order the reasons came. */
export function needsMoneyChip(row: NeedsMoneyShop, reason: NeedsMoneyReason, lang: ConsoleLang = "en"): string {
  if (lang === "ar") return needsMoneyChipAr(row, reason);
  switch (reason) {
    case "locked": {
      const since = row.lock_since ? ` since ${shortDay(row.lock_since)}` : "";
      const why = lockWords(row.lock_reason);
      return `Locked${since}${why ? ` (${why})` : ""}`;
    }
    case "debt":
      return `Owes ${formatCount(row.owed_iqd)}${row.debt_since ? ` since ${shortDay(row.debt_since)}` : ""}`;
    case "renewing_short": {
      const ends = row.renews_at ? ` ${shortDay(row.renews_at)}` : " soon";
      const needs = `, needs ${formatCount(row.short_iqd ?? row.price_iqd)}`;
      return `${row.on_trial ? "Trial ends" : "Renews"}${ends}${needs}`;
    }
    case "running_low": {
      const left = daysLeft(row);
      if (left === 0) return "Wallet empty";
      return `Runs out in about ${left} ${left === 1 ? "day" : "days"}`;
    }
  }
}

/** "3,450 د.ع", as the merchant app writes money. */
function dinars(n: number): string {
  return `${formatCount(n)} د.ع`;
}

/** Where the shop tops up, and the other way: a receipt on WhatsApp. */
const HOW_TO_PAY = "تكدر تشحن من الإعدادات ← الفوترة، أو دزلنا صورة وصل التحويل ونضيفه خلال دقايق.";

/** Why a shop is locked, as its lock screen says it ("تجربتك خلصت", "اشتراكك ما انخصم"). */
function lockedBecause(code: string | null): string {
  if (code === "trial_ended") return " لأن التجربة خلصت";
  if (code === "unpaid") return " لأن اشتراك الشهر ما انخصم";
  return "";
}

/**
 * The reminder for `reason`, in Iraqi Arabic, with the shop's own figures
 * filled in. It talks to the owner about "متجرك" (a shop's name often starts
 * with متجر already). Staff may edit it before it opens in WhatsApp.
 */
export function moneyReminderText(reason: NeedsMoneyReason, row: Omit<NeedsMoneyRow, "last_reminder">): string {
  const short = row.short_iqd ?? Math.max(row.price_iqd - row.balance_iqd, 0);
  switch (reason) {
    case "debt":
      return `هلا، محفظة متجرك بالسالب ${dinars(row.owed_iqd)} من أجور الطلبات الواصلة ورسائل واتساب. ${HOW_TO_PAY}`;
    case "locked": {
      const because = lockedBecause(row.lock_reason);
      // Money alone does not open a shop with renewal off (or one whose wallet
      // already covers the month): the owner presses Pay on the lock screen.
      if (short <= 0) {
        return `هلا، متجرك واكف${because}. رصيدك يكفي، بس لازم تدخل على لوحة التحكم وتضغط «ادفع من المحفظة» حتى يرجع يشتغل.`;
      }
      if (row.renewal_off) {
        return `هلا، متجرك واكف${because}. اشحن ${dinars(short)}، وبعدها ادخل على لوحة التحكم واضغط «ادفع من المحفظة» حتى يرجع يشتغل. ${HOW_TO_PAY}`;
      }
      return `هلا، متجرك واكف${because}. اشحن ${dinars(short)} حتى يرجع يشتغل. ${HOW_TO_PAY}`;
    }
    case "renewing_short": {
      const when = row.renews_at ? `يوم ${arabicDay(dayOf(row.renews_at))}` : "قريب";
      const before = row.renews_at ? "قبل هذا اليوم" : "قبلها";
      if (row.on_trial) {
        return `هلا، تجربة متجرك تخلص ${when}، وبعدها الاشتراك ${dinars(row.price_iqd)} بالشهر، ورصيدك هسه ${dinars(row.balance_iqd)}. اشحن ${dinars(short)} ${before} حتى ما يوكف المتجر. ${HOW_TO_PAY}`;
      }
      return `هلا، اشتراك متجرك يتجدد ${when} بسعر ${dinars(row.price_iqd)}، ورصيدك هسه ${dinars(row.balance_iqd)}. اشحن ${dinars(short)} ${before} حتى ما يوكف المتجر. ${HOW_TO_PAY}`;
    }
    case "running_low": {
      const left = daysLeft(row);
      const lasts = left === 0 ? "رصيد محفظة متجرك خلص" : `رصيد محفظة متجرك ${dinars(row.balance_iqd)} ويكفي تقريباً ${arabicDays(left)}`;
      return `هلا، ${lasts}. اشحن من الإعدادات ← الفوترة حتى تبقى رسائل واتساب توصل لزبائنك.`;
    }
  }
}
