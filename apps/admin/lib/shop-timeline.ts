/**
 * One dated list for a shop (board m5): money, changes staff made, support
 * steps and notes, each with who did it and, for money, the wallet after.
 *
 * The server turns the three tables into entries and cuts the page where every
 * table is still complete; the page groups order fees into one line per day.
 */

import { daysAr, formatCount, formatDay, formatDayTime, iqdAr } from "@/lib/format";
import type { ConsoleLang } from "@/lib/console-lang";
import { dayOf } from "@/lib/baghdad-day";
import { giftTitle, type GiftKind } from "@/lib/gift-words";
import { NEEDS_MONEY_REASONS, REMINDER_REASON_WORDS } from "@/lib/needs-money";
import { planLabel } from "@/types/admin";
import { CALL_OUTCOMES, CALL_OUTCOME_LABELS, CALL_OUTCOME_LABELS_AR, type CallOutcome } from "@/lib/support";
import { RECEIPT_QUESTION_LABELS, RECEIPT_QUESTION_TOPICS } from "@/lib/receipt-question-topics";

const callOutcomeOf = (value: unknown): CallOutcome | null => CALL_OUTCOMES.find((o) => o === value) ?? null;

/** What a gift row gave (wallet_transactions.gift_*, 20261129225951). */
export interface WalletGift {
  kind: GiftKind;
  days: number;
  worth_iqd: number;
  until: string;
}

export interface WalletRow {
  id: string;
  type: string;
  amount_iqd: number;
  balance_after_iqd: number;
  description: string | null;
  created_by: string | null;
  created_at: string;
  /** 'gift:<staff log id>' on a gift row: the staff step that gave it. */
  reference_id?: string | null;
  /** A gift row's days, worth and end, read apart (the route reads them only when there are gift rows). */
  gift?: WalletGift | null;
}

export interface LogRow {
  id: string;
  admin_user_id: string | null;
  admin_label: string | null;
  actor_email: string | null;
  action: string;
  details: Record<string, unknown> | null;
  created_at: string;
}

export interface NoteRow {
  id: string;
  admin_user_id: string | null;
  admin_label: string | null;
  content: string;
  created_at: string;
}

export type TimelineKind = "money" | "change" | "note";

export interface TimelineEntry {
  id: string;
  kind: TimelineKind;
  at: string;
  title: string;
  /** The reason, the note, or what the money was for. */
  detail: string | null;
  who: string;
  /** Signed: money in is positive, money out negative. */
  amount: number | null;
  walletAfter: number | null;
  /** A 55 IQD fee for one order; the page adds a day's fees into one line. */
  orderFee?: boolean;
  /**
   * The title and detail in Arabic, for the shop window (entryWords). The
   * server words each entry once in both languages, so the page can show
   * either without asking again; an entry without them reads in English.
   */
  ar?: { title: string; detail: string | null };
  /**
   * Money added by hand in the last 30 minutes that is not taken back yet
   * (package 3, idea 7): the timeline shows "Take back" with the time left.
   * Only super admins see the button; the database checks every rule again.
   */
  takeBack?: { txId: string; until: string };
  /** A call staff logged or changed, and how it ended: its row shows a phone. */
  call?: CallOutcome;
}

/** The title, detail and who of an entry in the page's language. */
export function entryWords(entry: TimelineEntry, lang: ConsoleLang = "en"): { title: string; detail: string | null; who: string } {
  if (lang !== "ar") return { title: entry.title, detail: entry.detail, who: entry.who };
  return {
    title: entry.ar?.title ?? entry.title,
    detail: entry.ar ? entry.ar.detail : entry.detail,
    who: whoWords(entry.who, lang),
  };
}

/** Who did it when no person did: renewals, order fees, the lock. */
export const AUTOMATIC = "Automatic";
/** Who wrote a note when neither a name nor a label was kept. */
const STAFF = "Staff";

/** The labels the database logs a step under when no staff member took it. */
const NOBODY_AR: Readonly<Record<string, string>> = {
  [AUTOMATIC]: "تلقائي",
  [STAFF]: "موظف",
  "The shop": "المتجر",
  "Receipt reader": "قارئ الوصولات",
};

/** Who did a step, in the page's language: a person's name is the same in both. */
export function whoWords(who: string, lang: ConsoleLang): string {
  return lang === "ar" ? (NOBODY_AR[who] ?? who) : who;
}

const CREDIT = new Set(["topup", "top_up", "deposit", "refund"]);
const DEBIT = new Set(["charge", "debit"]);
const TOP_UP_ACTIONS = new Set(["top_up_wallet", "top_up"]);
const CALL_ACTIONS = new Set(["support_task_logged", "support_call_edited"]);
/** The note itself is in the list; the end of a look-only visit has no shop. */
const SKIP_ACTIONS = new Set(["add_note", "mention_in_note", "support_view_end"]);
/** Their `reason` is a topic the system set, not words staff typed. */
const REASON_IS_TOPIC = /^support_/;
/** Their `reason` is a code their title already says in words. */
const REASON_IN_TITLE = new Set(["money_reminder"]);

const STATUS_WORDS: Record<string, string> = {
  suspended: "Put on hold",
  cancelled: "Cancelled",
  trial: "Back on trial",
  limited: "Limited",
};
const STATUS_WORDS_AR: Record<string, string> = {
  suspended: "انوقف",
  cancelled: "انلغى",
  trial: "رجع للتجربة",
  limited: "صار محدود",
};

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function nDays(n: number): string {
  return `${formatCount(n)} ${n === 1 ? "day" : "days"}`;
}

/** "طلب"، "طلبين"، "3 طلبات"، "12 طلب": Iraqi counting, as daysAr counts days. */
function ordersAr(n: number): string {
  if (n === 1) return "طلب";
  if (n === 2) return "طلبين";
  if (n >= 3 && n <= 10) return `${formatCount(n)} طلبات`;
  return `${formatCount(n)} طلب`;
}

/** A plan in an Arabic line: the plan's name stays as the console writes it. */
function planAr(plan: string): string {
  return plan === "internal" ? "Internal (بلا رسوم)" : `باقة ${planLabel(plan)}`;
}

const REMINDER_REASON_AR: Record<string, string> = {
  locked: "المتجر مقفول",
  debt: "المحفظة تحت الصفر",
  renewing_short: "الفلوس ما تكفي للتجديد",
  running_low: "المحفظة راح تخلص",
};
const RECEIPT_TOPIC_AR: Record<string, string> = {
  wrong_amount: "المبلغ غلط",
  unclear_photo: "الصورة مو واضحة",
  not_found: "الحوالة ما موجودة",
};
const CUSTOM_PURPOSE_AR: Record<string, string> = {
  confirmation: "التأكيد",
  reminder: "التذكير",
  discount: "الخصم",
};

function capitalise(value: string): string {
  return value ? value[0].toUpperCase() + value.slice(1) : value;
}

/** What a logged staff action did, in plain words; null leaves it out. */
export function changeTitle(action: string, details: Record<string, unknown> | null, lang: ConsoleLang = "en"): string | null {
  if (SKIP_ACTIONS.has(action)) return null;
  if (lang === "ar") return changeTitleAr(action, details);
  const d = details ?? {};
  const n = num(d.days);
  switch (action) {
    case "extend_trial":
      return n === null ? "Gave free trial days" : `Gave ${formatCount(n)} free trial ${n === 1 ? "day" : "days"}`;
    case "extend_subscription":
      return n === null ? "Gave free days this month" : `Gave ${formatCount(n)} free ${n === 1 ? "day" : "days"} this month`;
    case "convert_trial": {
      const period = num(d.duration_days) ?? n;
      const started = period === null ? "Started free time" : `Started ${nDays(period)} of free time`;
      const plan = text(d.plan);
      // Free time turns monthly renewal on; when staff had turned it off, the row says so (20261122165740).
      const renewal = d.auto_renew_turned_on === true ? ", monthly renewal turned back on" : "";
      if (!plan) return `${started}, no charge${renewal}`;
      return plan === "internal"
        ? `${started} on ${planLabel(plan)}, no charge${renewal}`
        : `${started} on the ${planLabel(plan)} plan, no charge${renewal}`;
    }
    case "add_lock_orders": {
      const orders = num(d.orders);
      return orders === null ? "Gave more store orders" : `Gave ${formatCount(orders)} more store ${orders === 1 ? "order" : "orders"}`;
    }
    case "force_unlock":
      return n === null ? "Unlocked, no charge" : `Unlocked for ${nDays(n)}, no charge`;
    case "status_change": {
      const status = text(d.status);
      if (status === "active") return text(d.previous_status) === "suspended" ? "Reactivated" : "Made active";
      return (status && STATUS_WORDS[status]) ?? "Status changed";
    }
    case "plan_change":
    case "change_plan": {
      const plan = text(d.plan);
      if (!plan) return "Plan changed";
      return plan === "internal" ? `Moved to ${planLabel(plan)}` : `Moved to the ${planLabel(plan)} plan`;
    }
    case "auto_renew_toggle":
      return d.auto_renew === false ? "Monthly renewal turned off" : "Monthly renewal turned on";
    case "pause_tenant": {
      const length = num(d.duration_days);
      return length === null ? "Paused, no end date" : `Paused for ${nDays(length)}`;
    }
    case "unpause_tenant":
      // The hourly job lifts a pause on its end date (lift_ended_pauses).
      return d.ended === true ? "Pause ended on its end date" : "Pause lifted";
    case "suspend":
    case "bulk_suspend":
      return "Put on hold";
    case "reactivate":
      return "Reactivated";
    case "top_up_wallet":
    case "top_up":
    case "bulk_top_up":
      return "Added money";
    case "claim_topup_request":
      return "Started checking a payment receipt";
    case "take_over_topup_request": {
      const from = text(d.previous_name);
      return from ? `Took over checking a payment receipt from ${from}` : "Took over checking a payment receipt";
    }
    case "set_transfer_number": {
      const number = text(d.transfer_no);
      return number ? `Wrote transfer number ${number} on a payment receipt` : "Cleared the transfer number on a payment receipt";
    }
    case "money_reminder": {
      const reason = NEEDS_MONEY_REASONS.find((r) => r === d.reason);
      return reason ? `Sent a payment reminder on WhatsApp: ${REMINDER_REASON_WORDS[reason]}` : "Sent a payment reminder on WhatsApp";
    }
    case "receipt_question": {
      const topic = RECEIPT_QUESTION_TOPICS.find((t) => t === d.topic);
      return topic
        ? `Asked the shop on WhatsApp about its receipt: ${RECEIPT_QUESTION_LABELS[topic].toLowerCase()}`
        : "Asked the shop on WhatsApp about its receipt";
    }
    case "pause_whatsapp":
      return "WhatsApp messages paused";
    case "resume_whatsapp":
      return "WhatsApp messages back on";
    case "custom_wa_step": {
      // A shop's paid custom WhatsApp message moved along (whatsapp/custom-templates).
      const message = text(d.purpose) ?? "WhatsApp";
      switch (text(d.step)) {
        case "at_meta":
          return `Custom ${message} message sent to Meta`;
        case "live":
          return `Custom ${message} message approved${text(d.category) ? ` (${text(d.category)})` : ""}`;
        case "rejected":
          return `Custom ${message} message rejected by Meta, refunded`;
        case "declined":
          return `Custom ${message} message declined by us, refunded`;
        case "withdrawn":
          // A live message staff took down; refunded_iqd is null when kept.
          return `Custom ${message} message taken down${d.refunded_iqd == null ? ", not refunded" : ", refunded"}`;
        default:
          return `Custom ${message} message changed`;
      }
    }
    case "update_tags":
      return "Tags changed";
    case "impersonate":
      // The old Impersonate button only opened the public store page.
      return "Opened the store page";
    case "support_view":
      return "Looked at the shop as the merchant";
    case "support_case_solved":
      return "Support question solved";
    case "support_case_assigned":
      return "Took a support question";
    case "support_case_handed_over":
      return "Support question handed to a colleague";
    case "support_reached_out":
      return "Reached out to the shop";
    case "support_shop_taken":
      return "Took the shop for support";
    case "support_shop_assigned": {
      // The merchants bulk bar's "Assign owner" (api/support/owner/bulk).
      if (!d.admin_id) return "Support owner removed";
      const name = text(d.admin_name);
      return name ? `Support owner set: ${name}` : "Support owner set";
    }
    case "support_task_logged": {
      // A call staff logged, with or without a task (support_log_shop_call
      // writes task_id null), in the Support page's outcome words (round 19:
      // "Support task noted | outcome: no_answer").
      const outcome = callOutcomeOf(d.outcome);
      if (!outcome) return "Support task noted";
      return `${d.task_id ? "Called the shop for a support task" : "Called the shop"}: ${CALL_OUTCOME_LABELS[outcome]}`;
    }
    case "support_call_edited": {
      const outcome = callOutcomeOf(d.outcome);
      return outcome ? `Changed a call: ${CALL_OUTCOME_LABELS[outcome]}` : "Changed a call";
    }
    case "take_back_topup": {
      const amount = num(d.amount_iqd);
      return amount === null ? "Money taken back" : `Money taken back: ${formatCount(amount)} IQD`;
    }
    case "owner_phone_changed":
      return "Owner's phone changed";
    case "owner_email_changed":
      return "Owner's login email changed";
    case "owner_login_link_sent":
      return "Login link sent to the owner";
    case "trial_withheld":
      return "Free trial not given";
    case "create_demo_store":
      return "Demo shop created";
    case "reset_demo_store":
      return "Demo shop reset";
    case "open_demo_store":
      return "Demo shop opened";
    default:
      return capitalise(action.replace(/_/g, " "));
  }
}

/** changeTitle in Arabic: the same steps, in the shop window's words. */
function changeTitleAr(action: string, details: Record<string, unknown> | null): string {
  const d = details ?? {};
  const n = num(d.days);
  switch (action) {
    case "extend_trial":
      return n === null ? "انطى أيام تجربة مجانية" : `انطى ${daysAr(n)} تجربة مجانية`;
    case "extend_subscription":
      return n === null ? "انطى أيام مجانية هالشهر" : `انطى ${daysAr(n)} مجانية هالشهر`;
    case "convert_trial": {
      const period = num(d.duration_days) ?? n;
      const started = period === null ? "بدا فترة مجانية" : `بدا فترة مجانية ${daysAr(period)}`;
      const plan = text(d.plan);
      const renewal = d.auto_renew_turned_on === true ? "، ورجع التجديد التلقائي يشتغل" : "";
      return plan ? `${started} على ${planAr(plan)}، بلا فلوس${renewal}` : `${started}، بلا فلوس${renewal}`;
    }
    case "add_lock_orders": {
      const orders = num(d.orders);
      return orders === null ? "انطى طلبات متجر زيادة" : `انطى ${ordersAr(orders)} زيادة للمتجر`;
    }
    case "force_unlock":
      return n === null ? "انفتح، بلا فلوس" : `انفتح لمدة ${daysAr(n)}، بلا فلوس`;
    case "status_change": {
      const status = text(d.status);
      if (status === "active") return text(d.previous_status) === "suspended" ? "رجع فعّال" : "صار فعّال";
      return (status && STATUS_WORDS_AR[status]) ?? "تغيّرت الحالة";
    }
    case "plan_change":
    case "change_plan": {
      const plan = text(d.plan);
      return plan ? `انتقل إلى ${planAr(plan)}` : "تغيّرت الباقة";
    }
    case "auto_renew_toggle":
      return d.auto_renew === false ? "انطفى التجديد التلقائي" : "اشتغل التجديد التلقائي";
    case "pause_tenant": {
      const length = num(d.duration_days);
      return length === null ? "توقف مؤقتاً، بلا تاريخ نهاية" : `توقف مؤقتاً لمدة ${daysAr(length)}`;
    }
    case "unpause_tenant":
      return d.ended === true ? "خلص التوقف بتاريخ نهايته" : "انشال التوقف";
    case "suspend":
    case "bulk_suspend":
      return "انوقف";
    case "reactivate":
      return "رجع فعّال";
    case "top_up_wallet":
    case "top_up":
    case "bulk_top_up":
      return "انضافت فلوس";
    case "claim_topup_request":
      return "بدا يدقق وصل دفع";
    case "take_over_topup_request": {
      const from = text(d.previous_name);
      return from ? `استلم تدقيق وصل دفع من ${from}` : "استلم تدقيق وصل دفع";
    }
    case "set_transfer_number": {
      const number = text(d.transfer_no);
      return number ? `كتب رقم الحوالة ${number} على وصل الدفع` : "مسح رقم الحوالة من وصل الدفع";
    }
    case "money_reminder": {
      const reason = NEEDS_MONEY_REASONS.find((r) => r === d.reason);
      return reason ? `دز تذكير دفع على واتساب: ${REMINDER_REASON_AR[reason]}` : "دز تذكير دفع على واتساب";
    }
    case "receipt_question": {
      const topic = RECEIPT_QUESTION_TOPICS.find((t) => t === d.topic);
      return topic ? `سأل المتجر على واتساب عن الوصل: ${RECEIPT_TOPIC_AR[topic]}` : "سأل المتجر على واتساب عن الوصل";
    }
    case "pause_whatsapp":
      return "رسائل واتساب توقفت";
    case "resume_whatsapp":
      return "رسائل واتساب رجعت";
    case "custom_wa_step": {
      const purpose = text(d.purpose);
      const message = `رسالة ${purpose ? (CUSTOM_PURPOSE_AR[purpose] ?? purpose) : "واتساب"} المخصصة`;
      switch (text(d.step)) {
        case "at_meta":
          return `${message} اندزت لـ Meta`;
        case "live":
          return `${message} انقبلت${text(d.category) ? ` (${text(d.category)})` : ""}`;
        case "rejected":
          return `${message} رفضتها Meta، ورجعت الفلوس`;
        case "declined":
          return `${message} رفضناها إحنا، ورجعت الفلوس`;
        case "withdrawn":
          return `${message} انشالت${d.refunded_iqd == null ? "، والفلوس ما رجعت" : "، ورجعت الفلوس"}`;
        default:
          return `${message} تغيّرت`;
      }
    }
    case "update_tags":
      return "تغيّرت التاغات";
    case "impersonate":
      return "فتح صفحة المتجر";
    case "support_view":
      return "شاف المتجر مثل ما يشوفه التاجر";
    case "support_case_solved":
      return "انحل سؤال دعم";
    case "support_case_assigned":
      return "استلم سؤال دعم";
    case "support_case_handed_over":
      return "انسلّم سؤال دعم لزميل";
    case "support_reached_out":
      return "تواصل ويا المتجر";
    case "support_shop_taken":
      return "استلم المتجر للدعم";
    case "support_shop_assigned": {
      if (!d.admin_id) return "انشال مسؤول الدعم";
      const name = text(d.admin_name);
      return name ? `صار مسؤول الدعم: ${name}` : "انحدد مسؤول الدعم";
    }
    case "support_task_logged": {
      const outcome = callOutcomeOf(d.outcome);
      if (!outcome) return "انسجلت مهمة دعم";
      return `${d.task_id ? "اتصل بالمتجر لمهمة دعم" : "اتصل بالمتجر"}: ${CALL_OUTCOME_LABELS_AR[outcome]}`;
    }
    case "support_call_edited": {
      const outcome = callOutcomeOf(d.outcome);
      return outcome ? `تعدّل اتصال: ${CALL_OUTCOME_LABELS_AR[outcome]}` : "تعدّل اتصال";
    }
    case "take_back_topup": {
      const amount = num(d.amount_iqd);
      return amount === null ? "انسحبت فلوس انضافت بالغلط" : `انسحبت فلوس انضافت بالغلط: ${iqdAr(amount)}`;
    }
    case "owner_phone_changed":
      return "تغيّر رقم صاحب المتجر";
    case "owner_email_changed":
      return "تغيّر إيميل دخول صاحب المتجر";
    case "owner_login_link_sent":
      return "انبعث رابط دخول لصاحب المتجر";
    case "trial_withheld":
      return "ما انطينا تجربة مجانية";
    case "create_demo_store":
      return "انسوى متجر العرض";
    case "reset_demo_store":
      return "متجر العرض رجع من جديد";
    case "open_demo_store":
      return "انفتح متجر العرض";
    default:
      // A step the console has no words for yet keeps its own name.
      return capitalise(action.replace(/_/g, " "));
  }
}

function changeDetail(action: string, details: Record<string, unknown> | null, lang: ConsoleLang = "en"): string | null {
  const d = details ?? {};
  if (action === "update_tags" && Array.isArray(d.tags)) {
    const tags = d.tags.filter((t): t is string => typeof t === "string");
    if (lang === "ar") return tags.length ? tags.join("، ") : "ماكو تاغات";
    return tags.length ? tags.join(", ") : "No tags";
  }
  if (action === "support_task_logged" || action === "support_call_edited") {
    // A call logged from the shop window keeps its note and the promised time.
    const at = text(d.call_back_at);
    const promise = at ? (lang === "ar" ? `نرجع نتصل ${formatDayTime(at, new Date(), "ar")}` : `Call back ${formatDayTime(at)}`) : null;
    return joined([promise, text(d.note)]);
  }
  if (action === "owner_phone_changed" || action === "owner_email_changed") {
    const from = text(d.from) ?? (lang === "ar" ? "ماكو" : "none");
    const to = text(d.to);
    return joined([to ? `${from} → ${to}` : null, text(d.reason)]);
  }
  if (REASON_IS_TOPIC.test(action) || REASON_IN_TITLE.has(action)) return null;
  return text(d.reason) ?? text(d.description);
}

// The database writes a plan charge's line with the plan's key
// (renew_subscription_core, change_plan): name the plan as the merchant does.
const MONTHLY_CHARGE = /^Monthly subscription - (\w+) plan$/;
const PLAN_UPGRADE = /^Plan upgrade to (\w+) plan \(rest of this month\)$/;

function walletDetail(description: string | null, lang: ConsoleLang = "en"): string | null {
  const said = text(description);
  if (said === null || said === "Order charge") return null;
  const ar = lang === "ar";
  const monthly = MONTHLY_CHARGE.exec(said);
  if (monthly) return ar ? `الباقة الشهرية: ${planLabel(monthly[1])}` : `Monthly plan: ${planLabel(monthly[1])}`;
  const upgrade = PLAN_UPGRADE.exec(said);
  if (upgrade) return ar ? `ترقية إلى ${planLabel(upgrade[1])}، لباقي هالشهر` : `Upgrade to ${planLabel(upgrade[1])}, rest of this month`;
  if (said === "AI photo pack") return ar ? "رصيد صور احترافية" : "Pack of professional photos";
  if (said === "AI product photo") return ar ? "صورة منتج احترافية" : "Professional product photo";
  return said;
}

/** giftWhat in Arabic: what a gift gave. */
function giftWhatAr(kind: GiftKind, n: number): string {
  switch (kind) {
    case "trial_days":
      return `${daysAr(n)} تجربة مجانية`;
    case "month_days":
      return `${daysAr(n)} مجانية هالشهر`;
    case "free_unlock":
      return `فتح مجاني لمدة ${daysAr(n)}`;
    case "paid_month":
      return `التجربة صارت ${daysAr(n)} مدفوعة مجاناً`;
  }
}

/** The minus line that takes back money added by mistake (admin_take_back_topup). */
const TAKEN_BACK = "take_back:";
const TAKEN_BACK_WORDS = /^Taken back: /;

function moneyTitle(row: WalletRow, lang: ConsoleLang = "en"): string {
  const type = row.type.toLowerCase();
  if (row.reference_id?.startsWith(TAKEN_BACK)) return lang === "ar" ? "انسحبت فلوس انضافت بالغلط" : "Money taken back";
  if (lang === "ar") {
    if (type === "gift") {
      return row.gift ? `هدية: ${giftWhatAr(row.gift.kind, row.gift.days)}، قيمتها ${formatCount(row.gift.worth_iqd)}` : "هدية أيام مجانية";
    }
    if (CREDIT.has(type)) return type === "refund" ? "استرجاع" : "انضافت فلوس";
    if (DEBIT.has(type)) return row.description === "Order charge" ? "رسم طلب" : "سحب";
    return type === "adjustment" ? "انصلحت المحفظة" : capitalise(type);
  }
  if (type === "gift") return row.gift ? giftTitle(row.gift.kind, row.gift.days, row.gift.worth_iqd) : "Gift of free days";
  if (CREDIT.has(type)) return type === "refund" ? "Refund" : "Money added";
  if (DEBIT.has(type)) return row.description === "Order charge" ? "Order fee" : "Charge";
  return type === "adjustment" ? "Wallet corrected" : capitalise(type);
}

/** A take-back line's reason without the database's "Taken back: " in front. */
function takenBackReason(row: WalletRow): string | null {
  if (!row.reference_id?.startsWith(TAKEN_BACK)) return row.description;
  return row.description?.replace(TAKEN_BACK_WORDS, "") ?? null;
}

/** Parts joined with " · ", or null when there are none. */
function joined(parts: ReadonlyArray<string | null>): string | null {
  return parts.filter((part): part is string => part !== null).join(" · ") || null;
}

function signed(row: WalletRow): number {
  const type = row.type.toLowerCase();
  const amount = Math.abs(row.amount_iqd);
  if (CREDIT.has(type)) return amount;
  if (DEBIT.has(type)) return -amount;
  return row.amount_iqd;
}

/**
 * Who a log row names: the staff member's name, else the email the database
 * kept, else "Automatic" for the system's own steps.
 */
export function logActor(row: Pick<LogRow, "admin_user_id" | "admin_label" | "actor_email">, names: ReadonlyMap<string, string>): string {
  const named = row.admin_user_id ? names.get(row.admin_user_id) : undefined;
  if (named) return named;
  if (row.actor_email) return row.actor_email;
  if (!row.admin_label || row.admin_label === "system") return AUTOMATIC;
  return row.admin_label;
}

export function toTimelineEntries(input: {
  wallet: readonly WalletRow[];
  logs: readonly LogRow[];
  notes: readonly NoteRow[];
  names: ReadonlyMap<string, string>;
}): TimelineEntry[] {
  const { names } = input;
  // A gift row and the staff step that gave it are one line: the gift's
  // title (days and worth), the step's reason and person.
  const stepOfGift = new Map<string, LogRow>();
  for (const row of input.logs) stepOfGift.set(`gift:${row.id}`, row);
  const giftSteps = new Set<string>();

  const money: TimelineEntry[] = input.wallet.map((row) => {
    if (row.type.toLowerCase() === "gift") {
      const step = row.reference_id ? stepOfGift.get(row.reference_id) : undefined;
      if (step) giftSteps.add(step.id);
      const until = row.gift ? `Until ${formatDay(row.gift.until)}` : null;
      const untilAr = row.gift ? `لغاية ${formatDay(row.gift.until, new Date(), "ar")}` : null;
      const reason = step ? changeDetail(step.action, step.details) : null;
      const reasonAr = step ? changeDetail(step.action, step.details, "ar") : null;
      return {
        id: `wallet-${row.id}`,
        kind: "money",
        at: row.created_at,
        title: moneyTitle(row),
        detail: joined([until, reason]),
        ar: { title: moneyTitle(row, "ar"), detail: joined([untilAr, reasonAr]) },
        who: step ? logActor(step, names) : (row.created_by && names.get(row.created_by)) || AUTOMATIC,
        // Free days are time, not money: no amount, and no wallet line.
        amount: null,
        walletAfter: null,
      };
    }
    return {
      id: `wallet-${row.id}`,
      kind: "money",
      at: row.created_at,
      title: moneyTitle(row),
      detail: walletDetail(takenBackReason(row)),
      ar: { title: moneyTitle(row, "ar"), detail: walletDetail(takenBackReason(row), "ar") },
      who: (row.created_by && names.get(row.created_by)) || AUTOMATIC,
      amount: signed(row),
      walletAfter: row.balance_after_iqd,
      ...(row.description === "Order charge" && DEBIT.has(row.type.toLowerCase()) ? { orderFee: true } : {}),
    };
  });

  // A staff top-up writes a wallet row and a log row: keep the wallet row, which
  // has the wallet after, and give it the staff member from the log.
  const changes: TimelineEntry[] = [];
  for (const row of input.logs) {
    if (giftSteps.has(row.id)) continue;
    if (TOP_UP_ACTIONS.has(row.action)) {
      const after = num(row.details?.new_balance_iqd);
      const amount = num(row.details?.amount_iqd) ?? num(row.details?.amount);
      const twin = money.find(
        (entry) => entry.amount !== null && entry.amount > 0 && entry.walletAfter === after && entry.amount === amount,
      );
      if (twin) {
        if (twin.who === AUTOMATIC) twin.who = logActor(row, names);
        continue;
      }
    }
    if (row.action === "take_back_topup") {
      // The minus wallet line says it already; it gets the person from the log.
      const line = input.wallet.find((w) => w.reference_id === `${TAKEN_BACK}${text(row.details?.tx_id) ?? ""}`);
      const twin = line ? money.find((entry) => entry.id === `wallet-${line.id}`) : undefined;
      if (twin) {
        if (twin.who === AUTOMATIC) twin.who = logActor(row, names);
        continue;
      }
    }
    const title = changeTitle(row.action, row.details);
    if (title === null) continue;
    const amount =
      TOP_UP_ACTIONS.has(row.action) || row.action === "bulk_top_up"
        ? (num(row.details?.amount_iqd) ?? num(row.details?.amount))
        : null;
    const call = CALL_ACTIONS.has(row.action) ? callOutcomeOf(row.details?.outcome) : null;
    changes.push({
      id: `log-${row.id}`,
      kind: amount === null ? "change" : "money",
      at: row.created_at,
      title,
      detail: changeDetail(row.action, row.details),
      ar: { title: changeTitle(row.action, row.details, "ar") ?? title, detail: changeDetail(row.action, row.details, "ar") },
      who: logActor(row, names),
      amount,
      walletAfter: num(row.details?.new_balance_iqd),
      ...(call && { call }),
    });
  }

  const notes: TimelineEntry[] = input.notes.map((row) => ({
    id: `note-${row.id}`,
    kind: "note",
    at: row.created_at,
    title: "Note",
    detail: row.content,
    ar: { title: "ملاحظة", detail: row.content },
    who: (row.admin_user_id && names.get(row.admin_user_id)) || row.admin_label || STAFF,
    amount: null,
    walletAfter: null,
  }));

  return [...money, ...changes, ...notes].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
}

/**
 * Where a page of the list ends. Each table was read newest first, `limit`
 * rows at most; a table that filled its limit may have older rows not read, so
 * the page stops at the newest of those tables' oldest rows. Null when every
 * table ran out: there is nothing older.
 */
export function timelineCutoff(sources: ReadonlyArray<ReadonlyArray<{ created_at: string }>>, limit: number): string | null {
  let cutoff: string | null = null;
  for (const rows of sources) {
    if (rows.length < limit) continue;
    const oldest = rows[rows.length - 1].created_at;
    if (cutoff === null || oldest > cutoff) cutoff = oldest;
  }
  return cutoff;
}

/** Keeps the entries the page can vouch for: none older than the cutoff. */
export function withinCutoff(entries: readonly TimelineEntry[], cutoff: string | null): TimelineEntry[] {
  return cutoff === null ? [...entries] : entries.filter((entry) => entry.at >= cutoff);
}

/**
 * Order fees become one line per Baghdad day, at the place of that day's
 * newest fee, with the sum and the wallet after the last one.
 */
export function groupOrderFees(entries: readonly TimelineEntry[]): TimelineEntry[] {
  const byDay = new Map<string, TimelineEntry[]>();
  for (const entry of entries) {
    if (!entry.orderFee) continue;
    const day = dayOf(entry.at);
    const list = byDay.get(day);
    if (list) list.push(entry);
    else byDay.set(day, [entry]);
  }

  const out: TimelineEntry[] = [];
  for (const entry of entries) {
    if (!entry.orderFee) {
      out.push(entry);
      continue;
    }
    const day = dayOf(entry.at);
    const fees = byDay.get(day);
    if (!fees || fees[0] !== entry) continue;
    const newest = fees[0];
    out.push({
      id: `fees-${day}`,
      kind: "money",
      at: newest.at,
      title: "Order fees",
      detail: `${formatCount(fees.length)} ${fees.length === 1 ? "order" : "orders"}`,
      ar: { title: "رسوم الطلبات", detail: ordersAr(fees.length) },
      who: AUTOMATIC,
      amount: fees.reduce((sum, fee) => sum + (fee.amount ?? 0), 0),
      walletAfter: newest.walletAfter,
    });
  }
  return out;
}

/** The reference a staff top-up's wallet line carries (lib/wallet-topup.ts). */
export const HAND_TOP_UP = "admin_topup:";
/** Minutes a top-up by hand may be taken back (admin_take_back_topup). */
export const TAKE_BACK_WINDOW_MS = 30 * 60_000;

/** The wallet lines added by hand that are still inside the take-back half hour. */
export function takeBackCandidates(rows: readonly WalletRow[], now: Date): WalletRow[] {
  return rows.filter(
    (row) =>
      row.type.toLowerCase() === "topup" &&
      row.created_by !== null &&
      row.reference_id?.startsWith(HAND_TOP_UP) === true &&
      now.getTime() - Date.parse(row.created_at) < TAKE_BACK_WINDOW_MS,
  );
}

/**
 * Marks each money line that may still be taken back with the time its half
 * hour ends. `takenBack` holds the ids already taken back. Spent money is the
 * database's call: it refuses with the reason, and the page says it.
 */
export function withTakeBack(
  entries: TimelineEntry[],
  candidates: readonly WalletRow[],
  takenBack: ReadonlySet<string>,
): TimelineEntry[] {
  const open = new Map(
    candidates
      .filter((row) => !takenBack.has(row.id))
      .map((row) => [`wallet-${row.id}`, { txId: row.id, until: new Date(Date.parse(row.created_at) + TAKE_BACK_WINDOW_MS).toISOString() }]),
  );
  if (open.size === 0) return entries;
  return entries.map((entry) => {
    const takeBack = open.get(entry.id);
    return takeBack ? { ...entry, takeBack } : entry;
  });
}
