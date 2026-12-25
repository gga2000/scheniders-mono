import { z } from "zod";
import type { ConsoleLang } from "@/lib/console-lang";
import { dayOf } from "@/lib/baghdad-day";
import { countAr, formatIQD, iqdAr } from "@/lib/format";
import { MONEY_IN_DAY_KEY, moneyDaySchema } from "@/lib/money-in-day";

/**
 * Close the day (admin app round 2, Ali's yes 24 Dec 2026): what staff read in
 * the Qi and Zain Cash apps beside what our receipts say for the same Baghdad
 * day (admin_money_close, 20261224190300). Each app is matched on its own: a
 * receipt counted under the wrong app leaves the total right and both apps
 * wrong. Ours is live, so a receipt approved after the close shrinks the
 * difference by itself.
 */

/** Under the Today tab's own key: whatever reads the day again reads its close too. */
export const MONEY_CLOSE_KEY = [...MONEY_IN_DAY_KEY, "close"] as const;
export const CLOSE_NOTE_MAX = 500;
const APP_MAX_IQD = 10_000_000_000;

export const CLOSE_APPS = ["qi", "zain"] as const;
export type CloseApp = (typeof CLOSE_APPS)[number];
/** Names stay in Latin letters in Arabic too, as the apps write them. */
export const CLOSE_APP_NAME: Record<CloseApp, string> = { qi: "Qi Card", zain: "Zain Cash" };
export const otherApp = (app: CloseApp): CloseApp => (app === "qi" ? "zain" : "qi");

const appSumsSchema = z.object({ in_iqd: z.number(), waiting_iqd: z.number(), refused_iqd: z.number() });
/** Our receipts in one app for one day: approved, still waiting, refused. */
export type AppSums = z.infer<typeof appSumsSchema>;

const dayCloseSchema = z.object({
  day: z.string(),
  /** By the day and app on the receipt, not the day staff approved it. */
  ours: z.object({ qi: appSumsSchema, zain: appSumsSchema }),
  /** Money staff added that day with no receipt: it names no app. */
  by_hand_iqd: z.number(),
  close: z
    .object({
      qi_iqd: z.number(),
      zain_iqd: z.number(),
      note: z.string().nullable(),
      closed_by: z.string(),
      closed_at: z.string(),
    })
    .nullable(),
});
export type DayClose = z.infer<typeof dayCloseSchema>;

const receiptRowSchema = z.object({
  id: z.string(),
  tenant_id: z.string(),
  shop: z.string().nullable(),
  app: z.enum(CLOSE_APPS),
  /** Only "in" is part of our figure. */
  state: z.enum(["in", "waiting", "refused", "taken_back"]),
  iqd: z.number(),
  sent_at: z.string(),
  /** A card payment, which has no receipt. */
  online: z.boolean(),
  receipt_path: z.string().nullable(),
});

/** admin_money_close()'s answer. */
export const moneyCloseRowsSchema = z.object({
  day: z.string(),
  today: z.string(),
  days: z.array(dayCloseSchema),
  /** What the picked day's figures are made of, in the order the shops sent it. */
  receipts: z.array(receiptRowSchema),
});

const dayReceiptSchema = receiptRowSchema.omit({ receipt_path: true }).extend({ receipt_url: z.string().nullable(), receipt_kind: z.enum(["image", "pdf"]) });
export type DayReceipt = z.infer<typeof dayReceiptSchema>;

/** What the page receives: each receipt with a short-lived link to its file, in place of its storage path. */
export const moneyCloseSchema = moneyCloseRowsSchema.extend({ receipts: z.array(dayReceiptSchema) });
export type MoneyClose = z.infer<typeof moneyCloseSchema>;

const appFigure = z.number().int().min(0).max(APP_MAX_IQD);
export const saveCloseSchema = z.object({
  day: moneyDaySchema,
  qi_iqd: appFigure,
  zain_iqd: appFigure,
  note: z.string().trim().max(CLOSE_NOTE_MAX).nullable(),
});
export type SaveClose = z.infer<typeof saveCloseSchema>;

/** What each app says more than our receipts, or less, below zero. */
export type CloseGaps = Record<CloseApp, number>;
export const gapsOf = (said: CloseGaps, ours: DayClose["ours"]): CloseGaps => ({
  qi: said.qi - ours.qi.in_iqd,
  zain: said.zain - ours.zain.in_iqd,
});

export type CloseState = "matches" | "differs" | "open" | "quiet";
/** A day with no receipt at all has nothing to close. */
export function closeState({ ours, close }: DayClose): CloseState {
  if (close) {
    const gaps = gapsOf({ qi: close.qi_iqd, zain: close.zain_iqd }, ours);
    return gaps.qi === 0 && gaps.zain === 0 ? "matches" : "differs";
  }
  return CLOSE_APPS.some((app) => ours[app].in_iqd + ours[app].waiting_iqd + ours[app].refused_iqd > 0) ? "open" : "quiet";
}

/**
 * The receipts that alone would explain an app's difference: one we counted,
 * as large as what the app is missing, or one we did not count, as large as
 * what it has more.
 */
export function likelyReceipts(receipts: DayReceipt[], gap: number | null): DayReceipt[] {
  if (!gap) return [];
  return receipts.filter((receipt) => receipt.iqd === Math.abs(gap) && (gap < 0) === (receipt.state === "in"));
}

/** Closed while the day still ran: what came in after it is in ours and not in what was typed. */
export const closedEarly = (day: DayClose): boolean => day.close !== null && dayOf(day.close.closed_at) === day.day;

const RECEIPTS_AR = { one: "وصل", two: "وصلين", few: "وصولات" };
const ofState = (receipts: DayReceipt[], state: DayReceipt["state"]) => receipts.filter((receipt) => receipt.state === state);
const sumOf = (receipts: DayReceipt[]): number => receipts.reduce((sum, receipt) => sum + receipt.iqd, 0);

/** "A receipt for 25,000 IQD", "3 وصولات بـ 43,000 IQD". */
function receiptsFor(receipts: DayReceipt[], ar: boolean): string {
  if (ar) return `${countAr(receipts.length, RECEIPTS_AR)} بـ ${iqdAr(sumOf(receipts))}`;
  return `${receipts.length === 1 ? "A receipt" : `${receipts.length} receipts`} for ${formatIQD(sumOf(receipts))}`;
}

/** One word for one receipt, for two and for more, as a sentence about them needs it. */
const agree = (receipts: DayReceipt[], one: string, two: string, more: string): string => (receipts.length === 1 ? one : receipts.length === 2 ? two : more);

/** Receipts of the day that may be in the app and are not in ours yet, or never will be. */
function notOurs(waiting: DayReceipt[], refused: DayReceipt[], ar: boolean): string[] {
  const lines: string[] = [];
  if (waiting.length > 0) {
    const state = ar ? agree(waiting, "بعده ينتظر الفحص", "بعدهم ينتظرون الفحص", "بعدها تنتظر الفحص") : agree(waiting, "still waits to be checked", "still wait to be checked", "still wait to be checked");
    lines.push(`${receiptsFor(waiting, ar)} ${state}.`);
  }
  if (refused.length > 0) {
    const state = ar ? agree(refused, "انرفض", "انرفضوا", "انرفضت") : agree(refused, "was refused", "were refused", "were refused");
    lines.push(`${receiptsFor(refused, ar)} ${state}.`);
  }
  return lines;
}

/** The one receipt that alone would explain the difference: what became of it, and what to do. */
function oneReceiptWords({ state, iqd }: DayReceipt, ar: boolean): string {
  const amount = ar ? iqdAr(iqd) : formatIQD(iqd);
  switch (state) {
    case "in":
      return ar
        ? `وصل بـ ${amount} بكد الفرق. يمكن مو حقيقي، أو فلوسه إجت بيوم ثاني. افحصه مرة ثانية.`
        : `One receipt for ${amount} is the same as the difference. It may not be real, or its money came on another day. Look at it again.`;
    case "waiting":
      return ar ? `وصل بـ ${amount} بعده ينتظر الفحص، بكد الفرق. افحصه أول.` : `A receipt for ${amount} still waits to be checked, the same as the difference. Check it first.`;
    case "refused":
      return ar ? `رفضنا وصل بـ ${amount}، بكد الفرق. افحصه مرة ثانية.` : `We refused a receipt for ${amount}, the same as the difference. Look at it again.`;
    case "taken_back":
      return ar ? `سحبنا فلوس وصل بـ ${amount}، بكد الفرق. افحصه مرة ثانية.` : `We took back the money of a receipt for ${amount}, the same as the difference. Look at it again.`;
  }
}

export interface AppNote {
  words: string;
  /** The receipt to look at again. One that waits is not named here: it is opened where it is decided. */
  receipt: DayReceipt | null;
}

/**
 * What to say under one app: what our figure leaves out, then what a
 * difference most likely is and where to look. Null when there is nothing to
 * say. `receipts` is the day's in this app. While the day is being closed
 * (`closing`), a receipt that waits is said once, over the button
 * (uncheckedWords), unless it may be the difference itself.
 */
export function appNote(
  { app, gap, otherGap, receipts, early, closing }: { app: CloseApp; gap: number | null; otherGap: number | null; receipts: DayReceipt[]; early: boolean; closing: boolean },
  lang: ConsoleLang,
): AppNote | null {
  const ar = lang === "ar";
  const say = (words: string, receipt: DayReceipt | null = null): AppNote => ({ words, receipt });
  const waiting = ofState(receipts, "waiting");
  const refused = ofState(receipts, "refused");
  if (!gap) {
    // An app that agrees with what we counted says a refused receipt was refused rightly. One that waits is still open.
    const open = closing ? [] : waiting;
    const wrong = gap === 0 ? [] : refused;
    const left = [...open, ...wrong];
    if (left.length === 0) return null;
    const notCounted = ar ? agree(left, "ما محسوب فوق.", "ما محسوبين فوق.", "ما محسوبة فوق.") : "Not counted above.";
    return say([...notOurs(open, wrong, ar), notCounted].join(" "));
  }
  // What one app has more, the other has less: one receipt under the wrong name, not two problems.
  if (otherGap === -gap) {
    const other = CLOSE_APP_NAME[otherApp(app)];
    if (gap > 0) return say(ar ? `وصلها محسوب على ${other}.` : `Its receipt is counted under ${other}.`);
    return say(ar ? `بيهم وصل فلوسه دخلت على ${other}.` : `One of these receipts was paid into ${other}.`);
  }
  if (gap < 0 && early) return say(ar ? "يمكن هاي وصولات إجت بعد ما انسد اليوم." : "These receipts may have come after the day was closed.");
  const likely = likelyReceipts(receipts, gap);
  if (likely.length === 1) return say(oneReceiptWords(likely[0], ar), likely[0].state === "waiting" ? null : likely[0]);
  if (gap < 0) {
    return say(
      ar
        ? "يمكن وصل مو حقيقي، أو فلوسه إجت بيوم ثاني. افحص وصولات هذا اليوم."
        : "A receipt may not be real, or its money came on another day. Check this day's receipts.",
    );
  }
  const lines = notOurs(waiting, refused, ar);
  if (gap > sumOf(waiting) + sumOf(refused)) lines.push(ar ? "يمكن واحد دفع وما دز وصل." : "Someone may have paid and sent no receipt.");
  return say(lines.join(" "));
}

/** Said where the day is closed: receipts of the day nobody has checked. Null when none waits. */
export function uncheckedWords(receipts: DayReceipt[], lang: ConsoleLang): string | null {
  const waiting = ofState(receipts, "waiting");
  if (waiting.length === 0) return null;
  const ar = lang === "ar";
  const rest = ar
    ? agree(waiting, "بعده ما انفحص، فما محسوب. افحصه قبل ما تسد.", "بعدهم ما انفحصوا، فما محسوبين. افحصهم قبل ما تسد.", "بعدها ما انفحصت، فما محسوبة. افحصها قبل ما تسد.")
    : agree(
        waiting,
        "is not checked yet, so it is not counted. Check it before you close.",
        "are not checked yet, so they are not counted. Check them before you close.",
        "are not checked yet, so they are not counted. Check them before you close.",
      );
  return `${receiptsFor(waiting, ar)} ${rest}`;
}

/** The day's verdict in one line, from both apps' differences. */
export function verdictWords({ qi, zain }: CloseGaps, { early, byHand }: { early: boolean; byHand: number }, lang: ConsoleLang): string {
  const ar = lang === "ar";
  if (qi === 0 && zain === 0) return ar ? "التطبيقين نفس وصولاتنا." : "Both apps say the same as our receipts.";
  if (early) {
    return ar
      ? "انسد قبل ما يخلص اليوم، واللي وصل بعدها يطلع فرق. افتح التطبيقين مرة ثانية وغيّر الأرقام."
      : "It was closed before the day was over, and what came after shows as a difference. Open both apps again and change the numbers.";
  }
  if (qi + zain === 0) {
    return ar ? "المجموع صح، يعني ماكو فلوس ناقصة. بس وصل واحد انحسب على التطبيق الثاني." : "The total is right, so no money is missing. One receipt is counted under the other app.";
  }
  if (qi + zain > 0) {
    const more = ar ? "بالمجموع، التطبيقين بيهم أكثر من وصولاتنا." : "Together, the apps have more than our receipts.";
    if (byHand === 0) return more;
    return `${more} ${ar ? `وانضاف ${iqdAr(byHand)} باليد بهذا اليوم، يمكن الفرق منها.` : `${formatIQD(byHand)} was added by hand this day, so the difference may be that.`}`;
  }
  return ar ? "بالمجموع، التطبيقين بيهم أقل من وصولاتنا." : "Together, the apps have less than our receipts.";
}

export function closeRefusal(error: { code?: string; message?: string } | null): { status: number; error: string } | null {
  if (error?.code === "P0001" && error.message === "close_day_not_yet") return { status: 400, error: "That day is not here yet" };
  if (error?.code === "42501") return { status: 403, error: "Your login cannot close a day" };
  return null;
}
