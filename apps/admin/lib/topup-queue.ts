import { z } from "zod";
import { supportClockStart, supportWaitMinutes } from "@scheniders/shared/support-hours";
import { lockedBecause } from "@/lib/billing-lock-label";
import { RECEIPT_QUESTION_TOPICS } from "@/lib/receipt-question-topics";
import { STAFF_REASON_MIN, STAFF_REASON_TOO_SHORT, staffReasonLetters } from "@/lib/billing-lock-tools";
import type { ConsoleLang } from "@/lib/console-lang";
import { formatDay, formatIQD, iqdAr, spanWords } from "@/lib/format";
import { staffRequestIdSchema } from "@/lib/staff-reason";
import { planLabel } from "@/types/admin";

/**
 * Shops that paid us by transfer and uploaded the receipt (Fermi B3). Read
 * from admin_topup_queue (20261116062511_fermi_qi_transfer_payments.sql; the
 * money desk's fields since 20261129230113): each request with what staff need
 * to decide it.
 */

/** The console's cache key for the queue (the page and the bell share it). */
export const TOPUP_QUEUE_KEY = ["admin", "wallet-topup-requests"] as const;

/** How a shop paid us, by the app's own name in both languages. */
export const METHOD_NAME = { zain_cash: "Zain Cash", qi_card: "Qi Card" } as const;

/** The least a shop's own transfer may be approved for: the merchant app's top-up minimum. */
export const TOPUP_MIN_IQD = 1_000;
/**
 * The least staff may add to a wallet by hand at once (Quick Top-Up, Add money
 * on a shop's page, bulk top-up). Ali's money rule, 23 Nov: 2,500 IQD, so a
 * typed "5" meant as 5,000 cannot go through.
 */
export const STAFF_TOPUP_MIN_IQD = 2_500;
/** The most IQD staff may add to a wallet at once; admin_topup_wallet checks it again. */
export const TOPUP_MAX_IQD = 10_000_000;
/** What one bulk top-up may add to each wallet: a whole number in IQD (the bulk route and dialog share it). */
export const bulkTopupAmountSchema = z.number().int().min(STAFF_TOPUP_MIN_IQD).max(TOPUP_MAX_IQD);
export const REJECT_REASON_MAX = 300;

const sameFileSchema = z.object({
  id: z.string().uuid(),
  display_id: z.number().int().nullable(),
  business_name: z.string().nullable(),
  outcome: z.enum(["approved", "rejected"]).nullable(),
  created_at: z.string(),
});

const billingSchema = z.object({
  locked: z.boolean(),
  reason: z.enum(["trial_ended", "unpaid"]).nullable(),
  plan: z.string().nullable(),
  price_iqd: z.coerce.number(),
  /** Renewal off: no job charges the month, so this payment alone does not open the lock (billing_lock_snapshot). */
  renewal_off: z.boolean(),
});

/** Another receipt, from any shop, that staff gave the same transfer number (topup_transfer_no_repeats). */
export const transferRepeatSchema = z.object({
  id: z.string().uuid(),
  tenant_id: z.string().uuid(),
  display_id: z.number().int().nullable(),
  business_name: z.string().nullable(),
  amount_iqd: z.number().int(),
  outcome: z.enum(["approved", "rejected"]).nullable(),
  created_at: z.string(),
  same_shop: z.boolean(),
});
export type TransferRepeat = z.infer<typeof transferRepeatSchema>;

/** A team note on a receipt (wallet_topup_notes). The shop never sees it. */
export const topupNoteSchema = z.object({
  id: z.string().uuid(),
  admin_name: z.string(),
  body: z.string(),
  created_at: z.string(),
});
export type TopupNote = z.infer<typeof topupNoteSchema>;

export const topupQueueRowSchema = z.object({
  id: z.string().uuid(),
  tenant_id: z.string().uuid(),
  display_id: z.number().int().nullable(),
  business_name: z.string().nullable(),
  tenant_status: z.string(),
  amount_iqd: z.number().int(),
  method: z.enum(["zain_cash", "qi_card"]),
  receipt_path: z.string(),
  created_at: z.string(),
  balance_iqd: z.coerce.number(),
  /** Null for a shop without a tenant row's billing (never expected). */
  billing: billingSchema.nullable(),
  same_file: z.array(sameFileSchema),
  same_amount_recent: z.number().int(),
  /*
   * The money desk's fields (20261129230113_money_desk_receipts_and_needs_money.sql).
   * That migration is applied after this console build is live (its header),
   * and the queue before it has none of them: they read as no owner phone,
   * nobody checking, no transfer number and no notes, so the page and the bell
   * keep working in between.
   */
  /** The shop owner's phone (tenants.contact_phone), for a message to them. */
  contact_phone: z.string().nullable().default(null),
  /** Who said "I'll check it", and when (wallet_topup_checks). */
  claimed_by: z.string().uuid().nullable().default(null),
  claimed_name: z.string().nullable().default(null),
  claimed_at: z.string().nullable().default(null),
  /** The transfer number staff read off the receipt, cleaned by the database. */
  transfer_no: z.string().nullable().default(null),
  transfer_no_repeats: z.array(transferRepeatSchema).default([]),
  notes: z.array(topupNoteSchema).default([]),
});

export const topupQueueSchema = z.object({ requests: z.array(topupQueueRowSchema) });

export type TopupQueueRow = z.infer<typeof topupQueueRowSchema>;

/** The last question staff opened WhatsApp with about a receipt (its receipt_question row in the staff log). */
export const receiptAskedSchema = z.object({ topic: z.enum(RECEIPT_QUESTION_TOPICS), at: z.string() });
export type ReceiptAsked = z.infer<typeof receiptAskedSchema>;

/** What the console receives: the row without its storage path, with a short-lived link. */
export const topupQueueItemSchema = topupQueueRowSchema.omit({ receipt_path: true }).extend({
  receipt_url: z.string().nullable(),
  receipt_kind: z.enum(["image", "pdf"]),
  asked: receiptAskedSchema.nullable().default(null),
});
export type TopupQueueItem = z.infer<typeof topupQueueItemSchema>;

export function receiptKind(path: string): "image" | "pdf" {
  return path.toLowerCase().endsWith(".pdf") ? "pdf" : "image";
}

/** Staff's decision: approve what really arrived, or refuse and say why. */
export const topupDecisionSchema = z.discriminatedUnion("approve", [
  z.object({
    approve: z.literal(true),
    amount: z.number().int().min(TOPUP_MIN_IQD).max(TOPUP_MAX_IQD).optional(),
    // Why a receipt already credited is credited again. Only a super admin can
    // use it; the database refuses it for anyone else (decide_wallet_topup_request).
    override_reason: z
      .string()
      .trim()
      .max(REJECT_REASON_MAX)
      .refine((reason) => staffReasonLetters(reason) >= STAFF_REASON_MIN, STAFF_REASON_TOO_SHORT)
      .optional(),
  }),
  z.object({
    approve: z.literal(false),
    // At least 3 letters in any script, as the box's rule line says (round 21,
    // UX new 7): "Qi 12" is not a reason the shop can act on.
    reason: z
      .string()
      .trim()
      .max(REJECT_REASON_MAX)
      .refine((reason) => staffReasonLetters(reason) >= STAFF_REASON_MIN, STAFF_REASON_TOO_SHORT),
  }),
]);
export type TopupDecision = z.infer<typeof topupDecisionSchema>;

/**
 * What the shop still needs to pay to use its plan: the next payment minus the
 * wallet, when the shop is locked. Zero when it is not locked or the wallet
 * already covers it.
 */
export function amountStillOwed(row: Pick<TopupQueueRow, "billing" | "balance_iqd">): number {
  if (!row.billing?.locked) return 0;
  return Math.max(0, row.billing.price_iqd - row.balance_iqd);
}

/**
 * The locked chip on a payment: why it is locked and what opens it. A paused
 * shop's lock does not open with money until the pause lifts
 * (settle_billing_lock answers on_hold), and a short wallet still has to be
 * paid first, so a paused shop says both. With renewal off no money opens it:
 * the shop pays on its lock screen, or staff turn renewal on (round 20). Null
 * when the shop is not locked.
 */
export function lockedChip(
  row: Pick<TopupQueueRow, "billing" | "balance_iqd" | "tenant_status">,
  lang: ConsoleLang = "en",
): string | null {
  if (!row.billing?.locked) return null;
  const why = lockedBecause(row.billing.reason, "", lang);
  const owed = amountStillOwed(row);
  if (lang === "ar") {
    if (row.billing.renewal_off) return `${why} · التجديد مطفي، فهاي الدفعة وحدها ما تفتحه`;
    if (row.tenant_status === "limited") {
      return owed > 0
        ? `${why} · متوقف مؤقتاً؛ يحتاج ${iqdAr(owed)}، وبعدين ينفتح أول ما ينشال الإيقاف`
        : `${why} · متوقف مؤقتاً، ينفتح أول ما ينشال الإيقاف`;
    }
    return owed > 0 ? `${why} · يحتاج ${iqdAr(owed)} حتى ينفتح` : `${why} · هاي الدفعة تفتحه`;
  }
  if (row.billing.renewal_off) return `${why} · renewal off, so this payment alone does not open it`;
  if (row.tenant_status === "limited") {
    return owed > 0
      ? `${why} · paused; needs ${formatIQD(owed)}, then opens once the pause lifts`
      : `${why} · paused, opens once the pause lifts`;
  }
  return owed > 0 ? `${why} · needs ${formatIQD(owed)} to open` : `${why} · this payment opens it`;
}

/**
 * The shop's plan, next payment and wallet on a request's card, the plan in
 * the merchant's words ("Start plan", "Internal (no billing)").
 */
export function billingLine(row: Pick<TopupQueueRow, "billing" | "balance_iqd">, lang: ConsoleLang = "en"): string {
  const plan = row.billing?.plan;
  if (lang === "ar") {
    const ar = [!plan ? "ماكو باقة" : plan === "internal" ? "Internal (بلا رسوم)" : `باقة ${planLabel(plan)}`];
    if (row.billing) ar.push(`الدفعة الجاية ${iqdAr(row.billing.price_iqd)}`);
    ar.push(`المحفظة ${iqdAr(row.balance_iqd)}`);
    return ar.join(" · ");
  }
  const parts = [!plan ? "No plan" : plan === "internal" ? planLabel(plan) : `${planLabel(plan)} plan`];
  if (row.billing) parts.push(`next payment ${formatIQD(row.billing.price_iqd)}`);
  parts.push(`wallet ${formatIQD(row.balance_iqd)}`);
  return parts.join(" · ");
}

/*
 * Inside an Arabic line "#100185" was drawn "100185#": this unseen
 * left-to-right mark in front keeps the sign on its number.
 */
const KEEP_HASH = "\u200E";

/** Why staff should look twice before approving, in plain words; empty when nothing stands out. */
export function topupWarnings(
  row: Pick<TopupQueueRow, "same_file" | "same_amount_recent" | "tenant_id">,
  lang: ConsoleLang = "en",
): string[] {
  const warnings: string[] = [];
  if (lang === "ar") {
    const states = { approved: "انقبل", rejected: "انرفض" } as const;
    for (const other of row.same_file) {
      const shop = other.display_id ? `متجر ${KEEP_HASH}#${other.display_id}` : (other.business_name ?? "متجر ثاني");
      warnings.push(`نفس ملف الوصل مال طلب من ${shop} (${other.outcome ? states[other.outcome] : "ينتظر"})`);
    }
    if (row.same_amount_recent > 0) {
      warnings.push(`${row.same_amount_recent} طلب ثاني بنفس المبلغ من هذا المتجر خلال 7 أيام`);
    }
    return warnings;
  }
  for (const other of row.same_file) {
    const shop = other.display_id ? `shop #${other.display_id}` : (other.business_name ?? "another shop");
    const state = other.outcome ?? "waiting";
    warnings.push(`Same receipt file as a request from ${shop} (${state})`);
  }
  if (row.same_amount_recent > 0) {
    warnings.push(
      `${row.same_amount_recent} other request${row.same_amount_recent === 1 ? "" : "s"} for the same amount from this shop within 7 days`,
    );
  }
  return warnings;
}

/**
 * How long a receipt has waited for the team, as a support chat: one sent at
 * night starts waiting at 9 AM Baghdad. The chip turns amber at 5 minutes and
 * red at 15 (lib/wait-tone.ts).
 */
export function receiptWait(createdAt: string, nowMs: number, lang: ConsoleLang = "en"): { minutes: number; label: string } {
  const sentMs = Date.parse(createdAt);
  const minutes = supportWaitMinutes(sentMs, nowMs);
  const ar = lang === "ar";
  if (nowMs < supportClockStart(sentMs)) return { minutes, label: ar ? "ينتظر من 9 الصبح" : "Waits from 9 AM" };
  if (minutes < 1) return { minutes, label: ar ? "هسه وصل" : "Just in" };
  return { minutes, label: `${ar ? "ينتظر" : "Waiting"} ${spanWords(minutes, lang)}` };
}

/**
 * "I'll check it" (false), or take a receipt over from the colleague checking
 * it (true), with the press's id: a press again after a lost answer logs once.
 */
export const topupClaimSchema = z.object({ take_over: z.boolean(), request_id: staffRequestIdSchema });

/** A team note is 1 to 500 characters (wallet_topup_notes.body). */
export const TOPUP_NOTE_MAX = 500;

/** A team note's words; the route adds the press's request id. */
export const topupNoteBodySchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, "Write the note first")
    .max(TOPUP_NOTE_MAX, `Keep the note under ${TOPUP_NOTE_MAX} characters`),
});

/** The longest transfer number staff may type before the database cleans it (40 letters and digits after). */
export const TRANSFER_NO_TYPED_MAX = 80;

/**
 * The transfer number as staff typed it, empty to clear it. The database
 * cleans and checks it, and logs a change.
 */
export const transferNoSchema = z.object({ transfer_no: z.string().max(TRANSFER_NO_TYPED_MAX) });

/** What the database refuses about a transfer number: the route answers with `words`, and an Arabic page says `ar`. */
export const TRANSFER_NO_REFUSALS: Record<string, { status: number; words: string; ar: string }> = {
  bad_number: { status: 400, words: "A transfer number is 4 to 40 letters and digits", ar: "رقم التحويل من 4 إلى 40 حرف ورقم." },
  repeat_needs_super_admin: {
    status: 403,
    words: "This number is on a receipt that was already added. Only a super admin can change it.",
    ar: "هالرقم على وصل انضاف من قبل. بس السوبر أدمن يكدر يغيره.",
  },
  already_decided: { status: 409, words: "This receipt was already decided.", ar: "هذا الوصل انحسم من قبل." },
  not_found: { status: 404, words: "Receipt not found", ar: "ما لكينا هذا الوصل." },
};

/** The route's words for a transfer number it did not save, in the page's language. */
export function transferRefusalWords(words: string, lang: ConsoleLang): string {
  const known = Object.values(TRANSFER_NO_REFUSALS).find((refusal) => refusal.words === words);
  return lang === "ar" && known ? known.ar : words;
}

const OUTCOME_WORDS: Record<NonNullable<TransferRepeat["outcome"]>, string> = { approved: "approved", rejected: "refused" };

/**
 * The warning for another receipt with the same transfer number, in parts so
 * the shop's name, often Arabic, sits in its own direction on the page.
 * `text` is the whole line.
 */
export interface TransferRepeatLine {
  /** Another shop's receipt: one transfer shown as two shops' payment, so it is said louder. */
  otherShop: boolean;
  intro: string;
  shop: string;
  /** " #100012", or "" for a shop without a number. */
  shopNo: string;
  after: string;
  text: string;
}

/**
 * One line for each other receipt with the same transfer number: plain for
 * the same shop (a receipt sent twice), stronger for another shop.
 */
export function transferRepeatLines(
  repeats: readonly TransferRepeat[],
  now: Date = new Date(),
  lang: ConsoleLang = "en",
): TransferRepeatLine[] {
  if (lang === "ar") {
    const states = { approved: "انقبل", rejected: "انرفض" } as const;
    return repeats.map((other) => {
      const intro = other.same_shop ? "نفس الرقم على وصل ثاني: " : "نفس الرقم على وصل من متجر ثاني: ";
      const shop = other.business_name ?? "متجر";
      const shopNo = other.display_id ? ` ${KEEP_HASH}#${other.display_id}` : "";
      const state = other.outcome ? states[other.outcome] : "ينتظر";
      const after = `، ${formatDay(other.created_at, now, "ar")}، ${state}${other.same_shop ? "" : ". شوفه قبل ما تضيف فلوس."}`;
      return { otherShop: !other.same_shop, intro, shop, shopNo, after, text: `${intro}${shop}${shopNo}${after}` };
    });
  }
  return repeats.map((other) => {
    const intro = other.same_shop ? "Same number on another receipt: " : "Same number on a receipt from another shop: ";
    const shop = other.business_name ?? "Shop";
    const shopNo = other.display_id ? ` #${other.display_id}` : "";
    const state = other.outcome ? OUTCOME_WORDS[other.outcome] : "waiting";
    const after = `, ${formatDay(other.created_at, now)}, ${state}${other.same_shop ? "" : ". Check before adding money."}`;
    return { otherShop: !other.same_shop, intro, shop, shopNo, after, text: `${intro}${shop}${shopNo}${after}` };
  });
}

/** An approved receipt that another receipt repeats (the 'repeats' of decide_wallet_topup_request). */
export const creditedRepeatSchema = z.object({
  id: z.string().uuid(),
  display_id: z.number().int().nullable(),
  business_name: z.string().nullable(),
  amount_iqd: z.number().int(),
  credited_iqd: z.number().int().nullable(),
  decided_at: z.string().nullable(),
  same_shop: z.boolean(),
  same_transfer_no: z.boolean(),
  same_file: z.boolean(),
});
export type CreditedRepeat = z.infer<typeof creditedRepeatSchema>;

/** The console's answer when the database refuses to credit a receipt twice (HTTP 422). */
export const repeatReceiptAnswerSchema = z.object({
  code: z.literal("repeat_receipt"),
  repeats: z.array(creditedRepeatSchema),
  can_override: z.boolean(),
});
export type RepeatReceiptAnswer = z.infer<typeof repeatReceiptAnswerSchema>;

/** What the words about a repeat need: the earlier receipt's shop and why it counts as a repeat. */
export type RepeatSummary = Pick<CreditedRepeat, "id" | "display_id" | "business_name" | "same_transfer_no" | "same_file"> & {
  /** Null when the queue cannot tell (the file match carries no shop id). */
  same_shop: boolean | null;
  /** When the shop sent the earlier receipt; the database's own answer does not say. */
  sent_at?: string | null;
};

/**
 * The approved receipts this one repeats, as far as the queue can tell before
 * the database decides: another receipt, from any shop, that was approved and
 * has the transfer number staff typed here, or the browser's file hash. The
 * database has the last word (it reads the stored file itself), so a repeat it
 * finds that this misses is shown when staff press Add.
 */
export function creditedRepeatsOf(row: Pick<TopupQueueRow, "same_file" | "transfer_no_repeats">): RepeatSummary[] {
  const found = new Map<string, RepeatSummary>();
  for (const other of row.transfer_no_repeats) {
    if (other.outcome !== "approved") continue;
    found.set(other.id, {
      id: other.id,
      display_id: other.display_id,
      business_name: other.business_name,
      same_shop: other.same_shop,
      sent_at: other.created_at,
      same_transfer_no: true,
      same_file: false,
    });
  }
  for (const other of row.same_file) {
    if (other.outcome !== "approved") continue;
    const known = found.get(other.id);
    if (known) known.same_file = true;
    else {
      found.set(other.id, {
        id: other.id,
        display_id: other.display_id,
        business_name: other.business_name,
        same_shop: null,
        sent_at: other.created_at,
        same_transfer_no: false,
        same_file: true,
      });
    }
  }
  return [...found.values()];
}

/**
 * The repeats that were not credited. The "Already credited" box names the
 * credited ones to whoever decides, so no second warning says them again.
 */
export const notCredited = <T extends { outcome: "approved" | "rejected" | null }>(repeats: readonly T[]): T[] =>
  repeats.filter((other) => other.outcome !== "approved");

/**
 * The list's mark for a receipt that repeats another one's file or transfer
 * number: "credited" when that one was already added to a wallet, "seen" when
 * it was refused or still waits. Null when nothing repeats.
 */
export function receiptRepeat(row: Pick<TopupQueueRow, "same_file" | "transfer_no_repeats">): "credited" | "seen" | null {
  if (creditedRepeatsOf(row).length > 0) return "credited";
  return row.same_file.length > 0 || row.transfer_no_repeats.length > 0 ? "seen" : null;
}

/** One line about an earlier credited receipt, in parts so the shop's name sits in its own direction. */
export interface RepeatLine {
  id: string;
  intro: string;
  shop: string;
  /** " #100012", or "" for a shop without a number. */
  shopNo: string;
  after: string;
  text: string;
}

export function repeatLines(repeats: readonly RepeatSummary[], now: Date, lang: ConsoleLang = "en"): RepeatLine[] {
  const ar = lang === "ar";
  return repeats.map((other) => {
    const [number, file, both] = ar ? ["نفس رقم التحويل", "نفس الملف", "نفس رقم التحويل ونفس الملف"] : ["Same transfer number", "Same file", "Same transfer number and file"];
    const why = other.same_transfer_no && other.same_file ? both : other.same_transfer_no ? number : file;
    const sent = other.sent_at ? (ar ? `، انرسل ${formatDay(other.sent_at, now, "ar")}` : `, sent ${formatDay(other.sent_at, now)}`) : "";
    const parts =
      other.same_shop === true
        ? { intro: ar ? `${why} مال وصل ثاني من هذا المتجر` : `${why} as another receipt from this shop`, shop: "", shopNo: "" }
        : {
            intro: ar ? `${why} مال وصل ` : `${why} as the receipt from `,
            shop: other.business_name ?? (ar ? "متجر ثاني" : "another shop"),
            shopNo: other.display_id ? ` ${ar ? KEEP_HASH : ""}#${other.display_id}` : "",
          };
    const after = ar ? `${sent}، وفلوسه انضافت.` : `${sent}. Its money was added.`;
    return { id: other.id, ...parts, after, text: `${parts.intro}${parts.shop}${parts.shopNo}${after}` };
  });
}

/** What the shop reads when its receipt was already used; staff may change it before they refuse. The shop's own language is not known, so it is Arabic like the ready messages. */
export const REPEAT_REFUSAL_AR = "هذا الوصل انضاف من قبل. إذا حولت مرة ثانية، دزلنا وصل التحويل الجديد.";

/** Where shops send the money, and what the printed receipt names (admin_settings 'topup_payment'). */
export const paymentDetailsSchema = z.object({
  qi_card: z.string().trim().max(40),
  qi_card_name: z.string().trim().max(80),
  zain_cash: z.string().trim().max(40),
  support_whatsapp: z.string().trim().max(20).regex(/^\+?\d*$/, "Digits only, with the country code (9647…)"),
  working_hours: z.string().trim().max(80),
  legal_name: z.string().trim().max(120),
});
export type PaymentDetails = z.infer<typeof paymentDetailsSchema>;

export const EMPTY_PAYMENT_DETAILS: PaymentDetails = {
  qi_card: "",
  qi_card_name: "",
  zain_cash: "",
  support_whatsapp: "",
  working_hours: "",
  legal_name: "",
};

/** The stored setting, read leniently: a field that is missing or not text reads as empty. */
export function readPaymentDetails(value: unknown): PaymentDetails {
  const stored = z.record(z.string(), z.unknown()).safeParse(value);
  if (!stored.success) return EMPTY_PAYMENT_DETAILS;
  const pick = (key: keyof PaymentDetails) => (typeof stored.data[key] === "string" ? (stored.data[key] as string).trim() : "");
  return {
    qi_card: pick("qi_card"),
    qi_card_name: pick("qi_card_name"),
    zain_cash: pick("zain_cash"),
    support_whatsapp: pick("support_whatsapp"),
    working_hours: pick("working_hours"),
    legal_name: pick("legal_name"),
  };
}

const alreadyDecidedSchema = z.object({ outcome: z.enum(["approved", "rejected"]).nullable() });

/**
 * What staff are told when a receipt they decide was decided first, by a
 * colleague or by their own earlier click. The server answers 409 and
 * changes nothing; the page used to treat that as its own success and say
 * nothing.
 */
export function alreadyDecidedText(body: unknown, lang: ConsoleLang = "en"): string {
  const parsed = alreadyDecidedSchema.safeParse(body);
  const outcome = parsed.success ? parsed.data.outcome : null;
  if (lang === "ar") {
    const doneAr = outcome === "approved" ? "انقبل" : outcome === "rejected" ? "انرفض" : "انحسم";
    return `هذا الوصل ${doneAr} من قبل، فقرارك ما غيّر شي.`;
  }
  const done = outcome === "approved" ? "approved" : outcome === "rejected" ? "refused" : "decided";
  return `This receipt was already ${done}, so your decision changed nothing.`;
}
