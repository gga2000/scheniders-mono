import { z } from "zod";
import type { TenantStatus, TrialPayment } from "@/types/admin";
import { CONVERT_ACTION, CONVERT_ACTION_AR, reactivateWords } from "./shop-actions";
import { SHOP_PAUSED, SHOP_PAUSED_AR } from "./billing-lock-tools";
import type { ConsoleLang } from "./console-lang";

/**
 * The status moves `admin_update_shop` refuses, in words staff can act on. The
 * card menu and the Pipeline ask `statusPickRefusal` before they offer a move,
 * so staff are never offered one the database will only refuse. The demo
 * store's refusal lives in `shop-update.ts`: the demo store is on no list.
 */
export const STATUS_REFUSALS = {
  /** "Limited" is a pause: the Pause button sets what is blocked and for how long. */
  use_pause: "Use Pause to limit a shop: it sets what is blocked and for how long.",
  /** A paused shop keeps its status until the pause is lifted. */
  paused: `${SHOP_PAUSED.error} (on its page).`,
  /** A trial shop leaves its trial on its own page, through convert-trial, never by picking Active. */
  still_trial: `This shop is on trial. Open its page and use "${CONVERT_ACTION}" to end its trial.`,
  /** Only a shop whose trial was never paid (or that has no subscription) can go back to Trial. */
  not_trialing: "This shop's subscription is no longer an unpaid trial, so it cannot go back to Trial.",
} as const;

export type StatusRefusal = keyof typeof STATUS_REFUSALS;

/** The same refusals in Arabic, for the pages that offer it. */
export const STATUS_REFUSALS_AR: Readonly<Record<StatusRefusal, string>> = {
  use_pause: "استخدم الإيقاف المؤقت حتى تقيّد متجر: هو يحدد شنو ينمنع ولشكد.",
  paused: `${SHOP_PAUSED_AR} (من صفحته).`,
  still_trial: `هذا المتجر بالتجربة. افتح صفحته واستخدم "${CONVERT_ACTION_AR}" حتى تخلص تجربته.`,
  not_trialing: "اشتراك هذا المتجر ما بقى تجربة ما مدفوعة، فما يكدر يرجع للتجربة.",
};

/** Why a status move is refused, in the page's language. */
export function statusRefusalText(refusal: StatusRefusal, lang: ConsoleLang = "en"): string {
  return lang === "ar" ? STATUS_REFUSALS_AR[refusal] : STATUS_REFUSALS[refusal];
}

/** What a status pick needs to know about the shop. */
export interface StatusPickShop {
  status: TenantStatus;
  /** Whether its trial was paid (`trialPayment`). */
  trial_payment: TrialPayment;
}

/** Why `admin_update_shop` would refuse moving `shop` to `to`; null when it accepts. */
export function statusPickRefusal(shop: StatusPickShop, to: TenantStatus): StatusRefusal | null {
  if (to === shop.status) return null;
  if (to === "limited") return "use_pause";
  if (shop.status === "limited") return "paused";
  if (shop.status === "trial" && to === "active") return "still_trial";
  if (to === "trial" && shop.trial_payment === "paid") return "not_trialing";
  return null;
}

/**
 * What `admin_update_shop` saves for a move it accepts: a trial that was never
 * paid comes back from hold or cancelled as a trial, even when Active is
 * picked. A shop with no subscription is saved as picked.
 */
export function statusPickSaves(shop: StatusPickShop, to: TenantStatus): TenantStatus {
  return to === "active" && shop.trial_payment === "never_paid" ? "trial" : to;
}

/** The newest subscription, as far as a status pick needs it. */
export interface PickSubscription {
  status: string;
  current_period_end: string | null;
}

/**
 * The trial was never paid: the subscription is still trialing, or past due
 * with its period ending at the trial end (the billing lock's mark of an
 * unpaid trial). `admin_update_shop` uses the same rule (`_trial_unpaid`):
 * such a shop may go back to Trial, and Active brings it back as Trial.
 */
export function isTrialUnpaid(subscription: PickSubscription, trialEndsAt: string | null): boolean {
  if (subscription.status === "trialing") return true;
  return (
    subscription.status === "past_due" &&
    trialEndsAt !== null &&
    subscription.current_period_end !== null &&
    Date.parse(subscription.current_period_end) === Date.parse(trialEndsAt)
  );
}

/**
 * Whether the shop's trial was paid, as `admin_update_shop` reads its newest
 * subscription. Trial can be picked unless it was paid; Active is saved as
 * Trial only for a trial never paid (`statusPickSaves`).
 */
export function trialPayment(subscription: PickSubscription | null | undefined, trialEndsAt: string | null): TrialPayment {
  if (!subscription) return "no_subscription";
  return isTrialUnpaid(subscription, trialEndsAt) ? "never_paid" : "paid";
}

/**
 * Said when the server saved Trial for another pick: a shop whose trial was
 * never paid comes back from hold as a trial, even when Active is picked
 * (`admin_update_shop`'s only rewrite). Null when it saved what was picked.
 */
export function statusLandedText(picked: TenantStatus, answer: unknown, lang: ConsoleLang = "en"): string | null {
  const saved = savedShopSchema.safeParse(answer);
  if (!saved.success || saved.data.status !== "trial" || picked === "trial") return null;
  return lang === "ar"
    ? "رجع للتجربة: تجربته ما اندفعت أبداً، فيرجع ينفتح كتجربة."
    : "Back on Trial: its trial was never paid, so it reopens as a trial.";
}

/**
 * The line under the Pipeline's confirm, for the status the move saves
 * (`statusPickSaves`). A trial never paid dragged to Active is told what
 * Reactivate tells on its page: it goes back to its trial, locked if that
 * trial has ended.
 */
export function stageMoveNote(
  picked: TenantStatus,
  saves: TenantStatus,
  trialEndsAt: string | null,
  now: Date,
  lang: ConsoleLang = "en",
): string {
  if (lang === "ar") return stageMoveNoteAr(picked, saves, trialEndsAt, now);
  if (saves !== picked) return reactivateWords("trial", trialEndsAt, now);
  if (saves === "trial") return "Its trial end date stays as it is. To give more days, use Give free days on its page.";
  if (saves === "suspended") return "The merchant will lose dashboard access until reactivated.";
  if (saves === "cancelled") return "The merchant will be marked as churned.";
  return "The merchant's status will update immediately.";
}

/** stageMoveNote in Arabic; the trial comeback says what reactivateWords("trial") says. */
function stageMoveNoteAr(picked: TenantStatus, saves: TenantStatus, trialEndsAt: string | null, now: Date): string {
  if (saves !== picked) {
    const ended = trialEndsAt !== null && Date.parse(trialEndsAt) <= now.getTime();
    return ended
      ? "المتجر يرجع لتجربته هسه. تجربته خلصت وما اندفعت، فيبقى مقفول لحد ما يدفع."
      : "المتجر يرجع لتجربته هسه: تجربته ما اندفعت أبداً.";
  }
  if (saves === "trial") return `يوم نهاية التجربة يبقى مثل ما هو. حتى تنطي أيام زيادة، استخدم "Give free days" من صفحته.`;
  if (saves === "suspended") return "التاجر راح ما يكدر يدخل للوحة التحكم لحد ما يرجع يتفعّل.";
  if (saves === "cancelled") return "التاجر راح ينحسب طالع.";
  return "حالة التاجر تتحدث هسه.";
}

/** The shop a status change answers with (`PATCH /api/merchants/[id]`), as far as the pick needs it. */
const savedShopSchema = z.object({ status: z.string() });
