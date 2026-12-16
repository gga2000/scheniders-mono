import { z } from "zod";
import type { AdminAction } from "@/types/admin";
import { MAX_FREE_UNLOCK_DAYS, SHOP_PAUSED, SHOP_PAUSED_AR } from "@/lib/billing-lock-tools";
import type { ConsoleLang } from "@/lib/console-lang";
import { MAX_TRIAL_EXTENSION_DAYS } from "@/lib/trial-extension";
import { endAfterDays, isSubscriptionRunning } from "@/lib/shop-actions";
import { GIFT_KINDS, type GiftKind } from "@/lib/gift-words";

/**
 * The Give tab of the money desk (Ali's yes 29 Nov, g3, g4, k4): one shop
 * found by its number, the free days it can take, and the gifts so far
 * (admin_gift_desk, 20261129225951). Free days go through the shop page's
 * own routes, with today's permissions: trial days need extend_trial
 * (support has it), free days this month and a free unlock need
 * manage_subscription (super admin).
 */

export const GIFT_DESK_KEY = ["admin", "money-desk", "gifts"] as const;

/** A gift row as admin_gift_desk returns it, the staff reason with it. */
const giftRowSchema = z.object({
  id: z.string(),
  kind: z.enum(GIFT_KINDS),
  days: z.number().int(),
  worth_iqd: z.number(),
  until: z.string(),
  created_at: z.string(),
  created_by: z.string().nullable(),
  reason: z.string().nullable(),
  actor_email: z.string().nullable(),
});

const recentGiftRowSchema = giftRowSchema.extend({
  tenant_id: z.string(),
  display_id: z.number().nullable(),
  business_name: z.string().nullable(),
});

const giftShopRowSchema = z.object({
  tenant_id: z.string(),
  display_id: z.number().nullable(),
  business_name: z.string().nullable(),
  /** tenant_effective_status: reads through a pause, so `paused` says it. */
  status: z.string(),
  paused: z.boolean(),
  plan: z.string().nullable(),
  price_iqd: z.number(),
  price_by_kind: z.object({
    trial_days: z.number(),
    month_days: z.number(),
    free_unlock: z.number(),
    paid_month: z.number(),
  }),
  is_demo: z.boolean(),
  is_prospect: z.boolean(),
  trial_ends_at: z.string().nullable(),
  sub_status: z.string().nullable(),
  current_period_end: z.string().nullable(),
  auto_renew: z.boolean().nullable(),
  balance_iqd: z.number(),
  lock_reason: z.string().nullable(),
  gifts: z.array(giftRowSchema),
});

export const giftDeskAnswerSchema = z.object({
  shop: giftShopRowSchema.nullable(),
  searched: z.number().nullable(),
  recent: z.array(recentGiftRowSchema),
});
export type GiftDeskAnswer = z.infer<typeof giftDeskAnswerSchema>;

/** A gift as the console shows it: who gave it by name, never their id. */
const giftSchema = giftRowSchema.omit({ created_by: true, actor_email: true }).extend({ by: z.string() });
export type Gift = z.infer<typeof giftSchema>;
const recentGiftSchema = recentGiftRowSchema.omit({ created_by: true, actor_email: true }).extend({ by: z.string() });
export type RecentGift = z.infer<typeof recentGiftSchema>;

const giftShopSchema = giftShopRowSchema.extend({ gifts: z.array(giftSchema) });
export type GiftShop = z.infer<typeof giftShopSchema>;

/** What GET /api/money-desk/gifts answers. */
export const giftDeskSchema = z.object({
  shop: giftShopSchema.nullable(),
  searched: z.number().nullable(),
  recent: z.array(recentGiftSchema),
});
export type GiftDesk = z.infer<typeof giftDeskSchema>;

/** A shop number as staff type it ("#100095", "100095"), or null when it is not one. */
export function shopNumberFrom(typed: string): number | null {
  const digits = typed.trim().replace(/^#/, "");
  if (!/^\d{1,12}$/.test(digits)) return null;
  const n = Number(digits);
  return n > 0 && Number.isSafeInteger(n) ? n : null;
}

/** The three ways the Give tab gives free days, by the shop's state. */
export type GiveStep = "trial" | "unlock" | "month";

interface StepRule {
  /** The shop page's route, under /api/merchants/<id>/. */
  route: "extend-trial" | "force-unlock" | "extend-subscription";
  permission: AdminAction;
  maxDays: number;
  /** The price its days are valued at (price_by_kind). */
  kind: GiftKind;
  title: string;
  titleAr: string;
}

export const GIVE_STEPS: Record<GiveStep, StepRule> = {
  trial: { route: "extend-trial", permission: "extend_trial", maxDays: MAX_TRIAL_EXTENSION_DAYS, kind: "trial_days", title: "Free trial days", titleAr: "أيام تجربة مجانية" },
  unlock: { route: "force-unlock", permission: "manage_subscription", maxDays: MAX_FREE_UNLOCK_DAYS, kind: "free_unlock", title: "Unlock free", titleAr: "افتح ببلاش" },
  month: { route: "extend-subscription", permission: "manage_subscription", maxDays: 365, kind: "month_days", title: "Free days this month", titleAr: "أيام مجانية هذا الشهر" },
};

/**
 * The step this shop takes free days by, or why it takes none: on trial
 * (locked or not), the trial gets longer; a paying shop locked for its month
 * is unlocked free; a paying shop that is not locked gets days on its month.
 * The routes refuse the rest too, with these reasons.
 */
export function giveStepFor(shop: GiftShop, lang: ConsoleLang = "en"): { step: GiveStep } | { why: string } {
  const ar = lang === "ar";
  if (shop.is_demo) return { why: ar ? "متجر التجربة (الديمو) ما ياخذ أيام مجانية." : "The demo store gets no free days." };
  if (shop.is_prospect) {
    return {
      why: ar
        ? "هذا المتجر انبنى لعميل محتمل. وقته المجاني يبدي من يسجّل."
        : "This store was built for a lead. Its free time starts when the lead signs up.",
    };
  }
  if (shop.paused) return { why: `${ar ? SHOP_PAUSED_AR : SHOP_PAUSED.error}.` };
  if (shop.status === "trial") return { step: "trial" };
  if (shop.status === "active") {
    if (shop.lock_reason !== null) return { step: "unlock" };
    if (isSubscriptionRunning(shop.sub_status)) return { step: "month" };
    return { why: ar ? "هذا المتجر ما عنده شهر شغّال نضيفله أيام." : "This shop has no running month to add days to." };
  }
  if (shop.status === "suspended") return { why: ar ? "هذا المتجر موقوف. رجّع تفعيله أول." : "This shop is on hold. Reactivate it first." };
  if (shop.status === "cancelled") return { why: ar ? "هذا المتجر طلع." : "This shop is cancelled." };
  const status = shop.status.replace(/_/g, " ");
  return { why: ar ? `هذا المتجر ${status}، فما ياخذ أيام مجانية.` : `This shop is ${status}, so it takes no free days.` };
}

const STATUS_WORDS: Record<string, string> = {
  trial: "On trial",
  active: "Paying",
  suspended: "On hold",
  cancelled: "Cancelled",
};

const STATUS_WORDS_AR: Record<string, string> = {
  trial: "تجربة",
  active: "يدفع",
  suspended: "موقوف",
  cancelled: "طلع",
};

/** Where the shop stands, in one or two words: "On trial", "Paying", "Paused". */
export function giftShopStatus(
  shop: Pick<GiftShop, "status" | "paused" | "is_demo" | "is_prospect">,
  lang: ConsoleLang = "en",
): string {
  const ar = lang === "ar";
  if (shop.is_demo) return ar ? "متجر ديمو" : "Demo store";
  if (shop.is_prospect) return ar ? "متجر عميل محتمل" : "Lead's store";
  if (shop.paused) return ar ? "متوقف مؤقتاً" : "Paused";
  return (ar ? STATUS_WORDS_AR : STATUS_WORDS)[shop.status] ?? shop.status.replace(/_/g, " ");
}

/** What `days` of this step are worth: the plan's monthly price / 30 x days, as the gift row will say. */
export function giftWorth(shop: GiftShop, step: GiveStep, days: number): number {
  return Math.round((shop.price_by_kind[GIVE_STEPS[step].kind] * days) / 30);
}

/**
 * When the free time ends, counted as the database counts it: a longer trial
 * or month from its end (from now when the end has passed); a free unlock
 * from now.
 */
export function giftUntil(shop: GiftShop, step: GiveStep, days: number, now: Date = new Date()): Date {
  if (step === "trial") return endAfterDays(shop.trial_ends_at, days, now);
  if (step === "month") return endAfterDays(shop.current_period_end, days, now);
  return endAfterDays(null, days, now);
}
