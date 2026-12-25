import { z } from "zod";
import type { ConsoleLang } from "@/lib/console-lang";
import { REJECT_REASON_MAX, TOPUP_QUEUE_KEY } from "@/lib/topup-queue";
import { STAFF_REASON_MIN, STAFF_REASON_TOO_SHORT, staffReasonLetters } from "@/lib/billing-lock-tools";

/**
 * A receipt that reads itself (admin app round 2, Ali's yes 24 Dec 2026):
 * Claude reads the photo, the database checks what was read
 * (20261224190200_receipt_reads_itself.sql), and staff see both beside the
 * photo. Switched on for adding, a receipt that passes everything is credited
 * at once and waits here for a second person's look.
 */

/** Under the queue's own key: whatever reads the receipts again reads this too. */
export const RECEIPT_READS_KEY = [...TOPUP_QUEUE_KEY, "reads"] as const;

export const READER_MODES = ["off", "read", "credit"] as const;
export type ReaderMode = (typeof READER_MODES)[number];
export const readerModeSchema = z.object({ mode: z.enum(READER_MODES) });

/** The most a receipt may be for to be added by itself (receipt_read_save holds the rule). */
export const SELF_ADD_MAX_IQD = 100_000;
/** This many waiting for a second look, and nothing more is added by itself (receipt_reader_full holds the rule). */
export const SECOND_LOOKS_MAX = 20;

export const CHECK_KEYS = ["amount", "number", "day", "account", "real"] as const;
export type CheckKey = (typeof CHECK_KEYS)[number];
/** What a doubt can be about; "whole" is the receipt itself, and is saved as null. */
export const DOUBT_PARTS = ["amount", "number", "day", "account"] as const;

const readRowSchema = z.object({
  id: z.string().uuid(),
  tenant_id: z.string().uuid(),
  display_id: z.number().int().nullable(),
  business_name: z.string().nullable(),
  method: z.enum(["zain_cash", "qi_card"]),
  asked_iqd: z.number().int(),
  receipt_path: z.string(),
  sent_at: z.string(),
  state: z.enum(["reading", "read", "failed"]),
  app: z.enum(["qi_card", "zain_cash", "other"]).nullable(),
  amount_iqd: z.number().nullable(),
  transfer_no: z.string().nullable(),
  paid_on: z.string().nullable(),
  to_account: z.string().nullable(),
  doubt: z.string().nullable(),
  /** The line that doubt is about: it may be what the shop wrote and still look edited. Null: the receipt as a whole. */
  doubt_about: z.enum(DOUBT_PARTS).nullable(),
  checks: z.record(z.enum(CHECK_KEYS), z.boolean()).nullable(),
  /** Added by itself then; it waits for a second look. */
  credited_at: z.string().nullable(),
});
/** admin_receipt_reads()'s answer. `by`: who turned the reader on; what it adds by itself is saved in that name. */
export const receiptReadsRowsSchema = z.object({ mode: z.enum(READER_MODES), by: z.string().nullable(), full: z.boolean(), reads: z.array(readRowSchema) });

const receiptReadSchema = readRowSchema
  .omit({ receipt_path: true })
  .extend({ receipt_url: z.string().nullable(), receipt_kind: z.enum(["image", "pdf"]) });
export type ReceiptRead = z.infer<typeof receiptReadSchema>;

/**
 * What the page receives. `has_key`: the server holds a Claude key, so turning
 * it on does something. `full`: SECOND_LOOKS_MAX wait for a second look.
 */
export const receiptReadsSchema = receiptReadsRowsSchema.extend({ has_key: z.boolean(), reads: z.array(receiptReadSchema) });
export type ReceiptReads = z.infer<typeof receiptReadsSchema>;

/** Longer than this with nothing read, and the reader is not coming (it takes a waiting photo within a minute). */
const READ_SOON_MS = 3 * 60_000;

/** Where the reader is with a waiting receipt's photo; null while it is switched off. */
export function photoState(
  reader: Pick<ReceiptReads, "mode" | "has_key"> | undefined,
  read: ReceiptRead | undefined,
  sentAt: string,
  nowMs: number,
): ReceiptRead["state"] | null {
  if (read) return read.state === "read" && !read.checks ? "failed" : read.state;
  if (!reader?.has_key || reader.mode === "off") return null;
  return nowMs - Date.parse(sentAt) < READ_SOON_MS ? "reading" : "failed";
}

/** A waiting receipt's photo is being read right now: its answer is seconds away. */
export function anyBeingRead(reads: ReceiptReads | undefined, waiting: { id: string; created_at: string }[], nowMs: number): boolean {
  return waiting.some((row) => photoState(reads, reads?.reads.find((read) => read.id === row.id), row.created_at, nowMs) === "reading");
}

/** The second look: it is fine, or the money goes back with a reason the shop reads. */
export const secondLookSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true) }),
  z.object({
    ok: z.literal(false),
    reason: z
      .string()
      .trim()
      .max(REJECT_REASON_MAX)
      .refine((reason) => staffReasonLetters(reason) >= STAFF_REASON_MIN, STAFF_REASON_TOO_SHORT),
  }),
]);
export type SecondLook = z.infer<typeof secondLookSchema>;

const CHECK_WORDS: Record<CheckKey, { good: [string, string]; bad: [string, string] }> = {
  amount: { good: ["Same amount", "نفس المبلغ"], bad: ["Not what the shop wrote", "مو نفس اللي كتبه المتجر"] },
  number: { good: ["Number is new", "الرقم جديد"], bad: ["Used before", "مستعمل من قبل"] },
  day: { good: ["Paid the day it was sent, or the day before", "تحول بيوم الإرسال أو قبله بيوم"], bad: ["Not the day it was sent", "مو يوم الإرسال"] },
  account: { good: ["To our account", "على حسابنا"], bad: ["Not our account", "مو على حسابنا"] },
  real: { good: ["Looks real", "يبين حقيقي"], bad: ["Look at the photo yourself", "شوف الصورة بنفسك"] },
};

const NOT_READ: [string, string] = ["Could not read it, look at the photo", "ما انقرى، شوف الصورة"];
const LOOKS_EDITED: [string, string] = ["Looks edited, see the photo", "يبين معدّل، شوف الصورة"];
const READ_FIELD = { amount: "amount_iqd", number: "transfer_no", day: "paid_on", account: "to_account", real: "app" } as const satisfies Record<CheckKey, keyof ReceiptRead>;

/** One line of what was read: good, with the words for it, or what is wrong with it. */
export interface ReadLine {
  key: CheckKey;
  good: string | null;
  wrong: string[];
}

/**
 * Our check on each line, with the reader's doubt on the line it is about: a
 * painted-over amount that equals the shop's must not wear a green tick.
 */
export function readLines(read: ReceiptRead, lang: ConsoleLang): ReadLine[] {
  const say = (words: [string, string]) => words[lang === "ar" ? 1 : 0];
  return CHECK_KEYS.map((key) => {
    const checked = read.checks?.[key] === true;
    const edited = read.doubt_about === key;
    const doubt = edited || (key === "real" && !checked && read.doubt_about === null) ? read.doubt : null;
    if (checked && !edited) return { key, good: say(CHECK_WORDS[key].good), wrong: [] };
    // The reader writes its doubt in Arabic, so an English page keeps our own words above it.
    const own = lang !== "ar" || !doubt;
    const wrong: string[] = [];
    if (!checked && (key !== "real" || own)) wrong.push(say(read[READ_FIELD[key]] === null ? NOT_READ : CHECK_WORDS[key].bad));
    if (edited && own) wrong.push(say(LOOKS_EDITED));
    if (doubt) wrong.push(doubt);
    return { key, good: null, wrong };
  });
}

/** The heading over the ones added by themselves: "2 added automatically, to check". */
export function addedAloneWords(count: number, lang: ConsoleLang): string {
  if (lang !== "ar") return `${count} added automatically, to check`;
  if (count === 1) return "وصل انضاف وحده، افحصه";
  if (count === 2) return "وصلين انضافوا وحدهم، افحصهم";
  return `${count} انضافت وحدها، افحصها`;
}

/** The database's refusals of a second look, as HTTP answers. */
export function secondLookRefusal(error: { code?: string; message?: string } | null): { status: number; error: string } | null {
  if (error?.code === "42501") return { status: 403, error: "Your login cannot check receipts" };
  if (error?.code !== "P0001") return null;
  if (error.message === "second_look_done") return { status: 409, error: "Someone already looked at this receipt" };
  if (error.message === "second_look_not_found") return { status: 404, error: "This receipt was not added by itself" };
  if (error.message === "second_look_needs_reason") return { status: 400, error: STAFF_REASON_TOO_SHORT };
  return null;
}
