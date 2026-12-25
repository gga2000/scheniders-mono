import { z } from "zod";
import type { ConsoleLang } from "@/lib/console-lang";
import { dayOf } from "@/lib/baghdad-day";
import { formatIQD, iqdAr } from "@/lib/format";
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

const dayReceiptSchema = z.object({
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
});
export type DayReceipt = z.infer<typeof dayReceiptSchema>;

export const moneyCloseSchema = z.object({
  day: z.string(),
  today: z.string(),
  days: z.array(dayCloseSchema),
  /** What the picked day's figures are made of, in the order the shops sent it. */
  receipts: z.array(dayReceiptSchema),
});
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

/** Receipts of the day that are in the app and not in ours yet, or never will be. */
function notOurs(ours: AppSums, ar: boolean): string[] {
  const lines: string[] = [];
  if (ours.waiting_iqd > 0) {
    lines.push(ar ? `وصولات بـ ${iqdAr(ours.waiting_iqd)} بعدها تنتظر الفحص.` : `Receipts for ${formatIQD(ours.waiting_iqd)} still wait to be checked.`);
  }
  if (ours.refused_iqd > 0) {
    lines.push(ar ? `وصولات بـ ${iqdAr(ours.refused_iqd)} انرفضت.` : `Receipts for ${formatIQD(ours.refused_iqd)} were refused.`);
  }
  return lines;
}

/**
 * The line under one app: what to know before its figure is typed, then what a
 * difference most likely is and where to look. Null when there is nothing to say.
 */
export function appWords(
  { app, gap, otherGap, ours, early }: { app: CloseApp; gap: number | null; otherGap: number | null; ours: AppSums; early: boolean },
  lang: ConsoleLang,
): string | null {
  const ar = lang === "ar";
  if (gap === 0) return null;
  const lines = notOurs(ours, ar);
  if (gap === null) return lines.length === 0 ? null : [...lines, ar ? "ما محسوبة فوق." : "Not counted above."].join(" ");
  // What one app has more, the other has less: one receipt under the wrong name, not two problems.
  if (otherGap === -gap) {
    const other = CLOSE_APP_NAME[otherApp(app)];
    if (gap > 0) return ar ? `وصلها محسوب على ${other}.` : `Its receipt is counted under ${other}.`;
    return ar ? `بيهم وصل فلوسه دخلت على ${other}.` : `One of these receipts was paid into ${other}.`;
  }
  if (gap < 0 && early) return ar ? "يمكن هاي وصولات إجت بعد ما انسد اليوم." : "These receipts may have come after the day was closed.";
  if (gap < 0) {
    return ar
      ? "يمكن وصل مو حقيقي، أو فلوسه إجت بيوم ثاني. افحص وصولات هذا اليوم."
      : "A receipt may not be real, or its money came on another day. Check this day's receipts.";
  }
  if (gap > ours.waiting_iqd + ours.refused_iqd) lines.push(ar ? "يمكن واحد دفع وما دز وصل." : "Someone may have paid and sent no receipt.");
  return lines.join(" ");
}

/** The day's verdict in one line, from both apps' differences. */
export function verdictWords({ qi, zain }: CloseGaps, { early, byHand }: { early: boolean; byHand: number }, lang: ConsoleLang): string {
  const ar = lang === "ar";
  if (qi === 0 && zain === 0) return ar ? "التطبيقين نفس وصولاتنا." : "Both apps say the same as our receipts.";
  if (early) {
    return ar
      ? "انسد قبل لا يخلص اليوم، واللي وصل بعدها يطلع فرق. افتح التطبيقين مرة ثانية وصححه."
      : "It was closed before the day was over, and what came after shows as a difference. Open both apps again and correct it.";
  }
  if (qi + zain === 0) {
    return ar ? "المجموع صح، يعني ماكو فلوس ناقصة. بس وصل واحد انحسب على التطبيق الثاني." : "The total is right, so no money is missing. One receipt is counted under the other app.";
  }
  if (qi + zain > 0) {
    const more = ar ? "بالمجموع، التطبيقين بيهم أكثر من وصولاتنا." : "Together, the apps have more than our receipts.";
    if (byHand === 0) return more;
    return `${more} ${ar ? `وانضاف ${formatIQD(byHand)} باليد بهذا اليوم، يمكن الفرق منها.` : `${formatIQD(byHand)} was added by hand this day, so the difference may be that.`}`;
  }
  return ar ? "بالمجموع، التطبيقين بيهم أقل من وصولاتنا." : "Together, the apps have less than our receipts.";
}

export function closeRefusal(error: { code?: string; message?: string } | null): { status: number; error: string } | null {
  if (error?.code === "P0001" && error.message === "close_day_not_yet") return { status: 400, error: "That day is not here yet" };
  if (error?.code === "42501") return { status: 403, error: "Your login cannot close a day" };
  return null;
}
