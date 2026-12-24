/*
 * Where a shop stands, in one line, and what happens next.
 *
 * The shop page showed a status chip and a plan chip, and the same shop could
 * read "Active" beside "CANCELLED". Staff are asked on the phone "why is my
 * shop closed?" and "when do you take the money?", so the page answers both:
 * what the shop is, since when and why, then the next charge with its day and
 * amount, or what opens the shop again.
 */
import type { MerchantDetail } from "@/hooks/use-merchant-detail";
import { formatDay, formatDayTime, formatIQD } from "@/lib/format";
import { isSubscriptionRunning } from "@/lib/shop-actions";
import { LOCK_REASON_WORDS, LOCK_REASON_WORDS_AR, lockOpensWords, renewalOffOpens } from "@/lib/billing-lock-label";
import type { ShopStop } from "@/lib/shop-stop";
import type { ConsoleLang } from "@/lib/console-lang";

export type ShopTone = "paying" | "trial" | "locked" | "paused" | "hold" | "ended" | "internal";

export interface ShopStatusLine {
  tone: ShopTone;
  /** One or two words for the chip: "Paying", "Locked". */
  label: string;
  /** What the shop is, since when and why. */
  sentence: string;
  /** What happens next, with its day and amount; null when nothing is due. */
  next: string | null;
}

const HOUR_MS = 60 * 60 * 1000;

type Detail = Pick<MerchantDetail, "tenant" | "wallet" | "subscription" | "billingLock" | "stoppedBy" | "paidPlan"> &
  Partial<Pick<MerchantDetail, "canForceUnlock">>;

/** "Wallet 4,000 IQD, short by 5,000 IQD." when the wallet cannot pay `price`. */
function shortBy(balance: number, price: number, ar: boolean): string {
  if (balance >= price) return "";
  return ar
    ? ` المحفظة ${formatIQD(balance)}، ناقصها ${formatIQD(price - balance)}.`
    : ` Wallet ${formatIQD(balance)}, short by ${formatIQD(price - balance)}.`;
}

/**
 * The same, for a charge still to come: an unpaid trial end or renewal locks
 * the shop. With its stop day read (lib/shop-stop), the order fees until then
 * are counted, so this line and the shop's card lack the same money.
 */
function shortByThen(balance: number, price: number, ar: boolean, stop: ShopStop | null): string {
  const fees = stop && stop.kind !== "none" ? stop.feesUntil : 0;
  const lacks = Math.ceil(price + fees - balance);
  const short =
    fees > 0 && lacks > 0
      ? ar
        ? ` المحفظة ${formatIQD(balance)}، ورسوم الطلبات لوقتها حوالي ${formatIQD(fees)}، ناقصها ${formatIQD(lacks)}.`
        : ` Wallet ${formatIQD(balance)}, order fees until then about ${formatIQD(fees)}, short by ${formatIQD(lacks)}.`
      : shortBy(balance, price, ar);
  return short && (ar ? `${short} ينقفل بذاك اليوم إذا ما انضافت فلوس.` : `${short} It locks that day unless money is added.`);
}

/** "First charge" or "Next charge", in the line's language. */
function chargeWord(which: "First" | "Next", ar: boolean): string {
  if (!ar) return `${which} charge`;
  return which === "First" ? "أول سحب" : "السحب الجاي";
}

/** A charge the next renewal run takes, for a period that has already ended. */
function chargeWithRenewal(which: "First" | "Next", balance: number, price: number, ar: boolean): string {
  const short = shortBy(balance, price, ar);
  if (ar) {
    return `${chargeWord(which, ar)} ${formatIQD(price)} ويا التجديد اليومي الجاي.${short && `${short} ينقفل وقتها إذا ما انضافت فلوس.`}`;
  }
  return `${which} charge ${formatIQD(price)} with the next daily renewal.${short && `${short} It locks then unless money is added.`}`;
}

/** A period that ends with renewal off: not charged, and the next daily renewal locks the shop. */
function notRenewed(ends: string, ar: boolean): string {
  return ar
    ? `${ends} وما تنسحب فلوسه: التجديد مطفي، فالمتجر ينقفل ويا التجديد اليومي الجاي.`
    : `${ends} and is not charged: renewal is off, so the shop locks with the next daily renewal.`;
}

/** `stop`: the shop's stop day where the page has read it (the shop window); its charge is the one of that day. */
export function shopStatusLine(detail: Detail, now: Date = new Date(), lang: ConsoleLang = "en", stop: ShopStop | null = null): ShopStatusLine {
  const { tenant, wallet, subscription, billingLock, stoppedBy, paidPlan } = detail;
  const ar = lang === "ar";
  const day = (value: string) => formatDay(value, now, lang);
  const balance = wallet?.balance_iqd ?? 0;
  // What the trial's end or the next renewal takes: the plan the shop moves to,
  // with its add-ons. billing_lock_snapshot adds it up as renew_subscription_core
  // charges it; the plan's list price left the add-ons and a waiting plan out.
  const price = stop && stop.kind !== "none" ? stop.charge : (billingLock?.price_iqd ?? 0);

  if (billingLock?.locked) {
    const reason = billingLock.reason
      ? (ar ? LOCK_REASON_WORDS_AR : LOCK_REASON_WORDS)[billingLock.reason]
      : ar
        ? "مقفول"
        : "Locked";
    const since = billingLock.since
      ? ar
        ? ` مقفول من ${day(billingLock.since)}.`
        : ` Locked since ${day(billingLock.since)}.`
      : "";
    return {
      tone: "locked",
      label: ar ? "مقفول" : "Locked",
      sentence: `${reason}.${since}`,
      // A paused shop, or one whose renewal is off, does not open with money
      // alone; the shop pressing Pay still needs the month in its wallet.
      next: `${lockOpensWords(billingLock.price_iqd, tenant.status === "limited", billingLock.renewal_off, detail.canForceUnlock, lang)}${shortBy(balance, billingLock.price_iqd, ar)}`,
    };
  }

  if (tenant.status === "limited") {
    const until = tenant.restrictions?.paused_until;
    const reasonText = tenant.restrictions?.reason;
    if (ar) {
      const why = reasonText ? ` السبب: ${reasonText}.` : "";
      return {
        tone: "paused",
        label: "متوقف مؤقتاً",
        sentence: `وقّفه ${stoppedBy?.who ?? "الموظفين"} مؤقتاً${until ? ` لحد ${formatDayTime(until, now, lang)}` : ""}.${why}`,
        next: null,
      };
    }
    const why = reasonText ? ` Reason: ${reasonText}.` : "";
    return {
      tone: "paused",
      label: "Paused",
      sentence: `Paused by ${stoppedBy?.who ?? "staff"}${until ? ` until ${formatDayTime(until, now)}` : ""}.${why}`,
      next: null,
    };
  }

  if (tenant.status === "suspended") {
    // Board m9: who stopped it and since when, so a colleague knows whom to ask.
    if (ar) {
      const by = stoppedBy ? ` من ${day(stoppedBy.at)}، وقّفه ${stoppedBy.who}` : "";
      return { tone: "hold", label: "موقوف", sentence: `موقوف${by}. ماكو رسوم شهرية وهو موقوف.`, next: null };
    }
    const by = stoppedBy ? ` since ${day(stoppedBy.at)}, by ${stoppedBy.who}` : "";
    return { tone: "hold", label: "On hold", sentence: `On hold${by}. No monthly fee while on hold.`, next: null };
  }

  if (tenant.status === "cancelled") {
    return ar
      ? { tone: "ended", label: "طلع", sentence: "طلع. ما تنسحب أي فلوس.", next: null }
      : { tone: "ended", label: "Cancelled", sentence: "Cancelled. Nothing is charged.", next: null };
  }

  if (tenant.plan === "internal") {
    return ar
      ? { tone: "internal", label: "داخلي", sentence: "متجرنا إحنا. ما تنسحب منه فلوس أبداً.", next: null }
      : { tone: "internal", label: "Internal", sentence: "Our own shop. It is never billed.", next: null };
  }

  // The demo store (Fermi B13): its month renews at no charge (renew_subscription_core).
  if (tenant.is_demo) {
    return ar
      ? { tone: "internal", label: "متجر العرض", sentence: "متجر العرض. ما تنسحب منه فلوس أبداً.", next: null }
      : { tone: "internal", label: "Demo", sentence: "The demo store. It is never charged.", next: null };
  }

  // Renewal off (staff): the period's end is not charged and the shop locks,
  // like an unpaid month (20261119073654_renewal_off_stops_charge).
  const renewalOff = subscription?.auto_renew === false;

  if (tenant.status === "trial") {
    const ends = tenant.trial_ends_at;
    const next =
      ends && renewalOff
        ? ar
          ? `التجربة تخلص يوم ${day(ends)} وما تنسحب فلوسها: التجديد مطفي، فالمتجر ينقفل وقتها.`
          : `The trial ends on ${day(ends)} and is not charged: renewal is off, so the shop locks then.`
        : ends && price > 0
          ? ar
            ? `أول سحب ${formatIQD(price)} يوم ${day(ends)}.${shortByThen(balance, price, ar, stop)}`
            : `First charge ${formatIQD(price)} on ${day(ends)}.${shortByThen(balance, price, ar, stop)}`
          : null;
    const sentence = ar
      ? ends
        ? `تجربة لحد ${formatDayTime(ends, now, lang)}.`
        : "بالتجربة."
      : ends
        ? `Trial until ${formatDayTime(ends, now)}.`
        : "On trial.";
    return { tone: "trial", label: ar ? "تجربة" : "Trial", sentence, next };
  }

  // Active: the subscription says whether and when the next month is charged.
  if (!subscription || !isSubscriptionRunning(subscription.status)) {
    return {
      tone: "ended",
      label: ar ? "فعّال" : "Active",
      sentence: ar
        ? "فعّال، بس اشتراكه خلص، فما تنسحب منه فلوس."
        : "Active, but its subscription has ended, so it is not billed.",
      next: null,
    };
  }
  const end = subscription.current_period_end;
  /** "Next charge 9,000 IQD on Thu 19 Nov." with what the wallet lacks. */
  const chargeOn = (which: "First" | "Next") =>
    ar
      ? `${chargeWord(which, ar)} ${formatIQD(price)} يوم ${day(end)}.${shortByThen(balance, price, ar, stop)}`
      : `${which} charge ${formatIQD(price)} on ${day(end)}.${shortByThen(balance, price, ar, stop)}`;

  // A running month with no charge behind it is free time: a converted lead,
  // free days, a free unlock. The Paying page leaves such a shop out, and the
  // page said "Paying" for a shop never charged (round 18). "No plan charge":
  // the wallet may have paid order fees, never a plan month.
  const charged = paidPlan.month_end !== null && Date.parse(paidPlan.month_end) > now.getTime();
  if (!charged && subscription.status !== "past_due" && Date.parse(end) > now.getTime()) {
    const start = day(subscription.current_period_start);
    const sentence =
      paidPlan.month_end === null
        ? ar
          ? `ما انسحب سعر باقة لحد هسه. وقت مجاني من ${start} لـ ${day(end)}.`
          : `No plan charge yet. Free time from ${start} to ${day(end)}.`
        : ar
          ? `ما انسحبت فلوس على هاي المدة: آخر شهر مدفوع خلص يوم ${day(paidPlan.month_end)}. مجاني لحد ${day(end)}.`
          : `Not charged for this time: its last paid month ended on ${day(paidPlan.month_end)}. Free until ${day(end)}.`;
    const label = ar ? "وقت مجاني" : "Free time";
    if (renewalOff) {
      const ends = ar ? `الوقت المجاني يخلص يوم ${day(end)}` : `The free time ends on ${day(end)}`;
      return { tone: "paying", label, sentence, next: notRenewed(ends, ar) };
    }
    const first = paidPlan.first_paid_at === null ? "First" : "Next";
    return { tone: "paying", label, sentence, next: price > 0 ? chargeOn(first) : null };
  }

  // A period that has ended and waits for the renewal run. It was paid only
  // when its charged month reaches the period's end: free days move the end
  // past the paid month and keep its start (round 20), and a converted shop's
  // free year was never charged (round 19). Either way it is not "Paying".
  const ended = Date.parse(end) <= now.getTime();
  const periodCharged = paidPlan.month_end !== null && Date.parse(paidPlan.month_end) >= Date.parse(end);
  // Renewal off and the period over: the next daily renewal does not charge
  // it and locks the shop, paid month or free time alike.
  if (ended && renewalOff && subscription.status !== "past_due") {
    const opens = renewalOffOpens(price > 0 ? price : null, lang);
    return ar
      ? {
          tone: "ended",
          label: "ما تجدد",
          sentence: `${periodCharged ? "هذا الشهر" : "الوقت المجاني"} خلص يوم ${day(end)}. التجديد مطفي، فما تنسحب فلوسه.`,
          next: `المتجر ينقفل ويا التجديد اليومي الجاي، لحد ما ${opens}.`,
        }
      : {
          tone: "ended",
          label: "Not renewed",
          sentence: `${periodCharged ? "This month" : "Free time"} ended on ${day(end)}. Renewal is off, so it is not charged.`,
          next: `The shop locks with the next daily renewal, until ${opens}.`,
        };
  }
  if (ended && !periodCharged && subscription.status !== "past_due") {
    const endedOn = ar ? `الوقت المجاني خلص يوم ${day(end)}.` : `Free time ended on ${day(end)}.`;
    const which = paidPlan.first_paid_at === null ? "First" : "Next";
    return {
      tone: "trial",
      label: ar ? "مستحق" : "Due",
      sentence: endedOn,
      next: price > 0 ? chargeWithRenewal(which, balance, price, ar) : null,
    };
  }

  // Free days this month move the period's end past the paid month's own end
  // (admin_extend_subscription moves only current_period_end): say the two
  // apart, so "until when did I pay?" gets the paid month's end, as on the
  // Paying page (round 21, data new 4).
  // Free days are whole days; the renewal sets both ends the same way (start + 30 days).
  const paidUntil =
    paidPlan.month_end !== null && Date.parse(end) - Date.parse(paidPlan.month_end) >= HOUR_MS ? paidPlan.month_end : null;
  const runs = paidUntil
    ? ar
      ? `مدفوع لحد ${day(paidUntil)}، بعدين أيام مجانية لـ ${day(end)}.`
      : `Paid until ${day(paidUntil)}, then free days to ${day(end)}.`
    : ar
      ? `هذا الشهر من ${day(subscription.current_period_start)} لـ ${day(end)}.`
      : `This month runs from ${day(subscription.current_period_start)} to ${day(end)}.`;
  const paying = ar ? "يدفع" : "Paying";
  if (renewalOff) {
    const off = ar ? "يدفع. التجديد مطفي." : "Paying. Renewal is off.";
    const ends = ar
      ? `${paidUntil ? "هاي المدة تخلص" : "الشهر يخلص"} يوم ${day(end)}`
      : `${paidUntil ? "This period" : "The month"} ends on ${day(end)}`;
    return {
      tone: "paying",
      label: paying,
      sentence: paidUntil ? `${off} ${runs}` : off,
      next: notRenewed(ends, ar),
    };
  }
  if (subscription.status === "past_due") {
    return {
      tone: "paying",
      label: ar ? "متأخر" : "Behind",
      sentence: ar ? "الشهر اللي فات ما مدفوع لحد هسه." : "The last month is not paid yet.",
      next: price > 0 ? chargeOn("Next") : null,
    };
  }
  // A paid month that has ended and waits for the renewal run: the charge
  // comes with the run, not on the month's last day, which has passed (round 20).
  if (ended) {
    return {
      tone: "paying",
      label: paying,
      sentence: ar ? `يدفع. هذا الشهر خلص يوم ${day(end)}.` : `Paying. This month ended on ${day(end)}.`,
      next: price > 0 ? chargeWithRenewal("Next", balance, price, ar) : null,
    };
  }
  return {
    tone: "paying",
    label: paying,
    sentence: `${paying}. ${runs}`,
    next: price > 0 ? chargeOn("Next") : null,
  };
}
