import { z } from "zod";
import type { ConsoleLang } from "@/lib/console-lang";
import { formatIQD } from "@/lib/format";
import { MONEY_IN_DAY_KEY, moneyDaySchema } from "@/lib/money-in-day";

/**
 * Close the day (admin app round 2, Ali's yes 24 Dec 2026): what staff read in
 * the Qi and Zain Cash apps beside what our receipts say for the same Baghdad
 * day (admin_money_close, 20261224190100). Ours is live, so a receipt approved
 * after the close shrinks the difference by itself.
 */

/** Under the Today tab's own key: whatever reads the day again reads its close too. */
export const MONEY_CLOSE_KEY = [...MONEY_IN_DAY_KEY, "close"] as const;
export const CLOSE_NOTE_MAX = 500;
const APP_MAX_IQD = 10_000_000_000;

const dayCloseSchema = z.object({
  day: z.string(),
  /** By the day the shop sent the money, not the day staff approved it. */
  ours: z.object({ qi_iqd: z.number(), zain_iqd: z.number(), waiting_iqd: z.number(), refused_iqd: z.number() }),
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

export const moneyCloseSchema = z.object({ day: z.string(), today: z.string(), days: z.array(dayCloseSchema) });
export type MoneyClose = z.infer<typeof moneyCloseSchema>;

const appFigure = z.number().int().min(0).max(APP_MAX_IQD);
export const saveCloseSchema = z.object({
  day: moneyDaySchema,
  qi_iqd: appFigure,
  zain_iqd: appFigure,
  note: z.string().trim().max(CLOSE_NOTE_MAX).nullable(),
});
export type SaveClose = z.infer<typeof saveCloseSchema>;

export const oursTotal = (day: Pick<DayClose, "ours">): number => day.ours.qi_iqd + day.ours.zain_iqd;

/** What the apps say more than us (or less, below zero). Null while a day is open. */
export function closeGap(day: DayClose): number | null {
  return day.close ? day.close.qi_iqd + day.close.zain_iqd - oursTotal(day) : null;
}

export type CloseState = "matches" | "differs" | "open" | "quiet";
/** A day with no receipt at all has nothing to close. */
export function closeState(day: DayClose): CloseState {
  const gap = closeGap(day);
  if (gap !== null) return gap === 0 ? "matches" : "differs";
  return oursTotal(day) + day.ours.waiting_iqd + day.ours.refused_iqd === 0 ? "quiet" : "open";
}

/** What a difference most likely is, and where to look. Null when it matches. */
export function gapWords(gap: number, ours: DayClose["ours"], lang: ConsoleLang): string | null {
  if (gap === 0) return null;
  const ar = lang === "ar";
  const lines: string[] = [];
  if (gap > 0) {
    lines.push(ar ? `بالتطبيقات أكثر من هنا بـ ${formatIQD(gap)}.` : `${formatIQD(gap)} more in the apps than here.`);
    if (ours.waiting_iqd > 0) {
      lines.push(ar ? `وصولات بـ ${formatIQD(ours.waiting_iqd)} لهسه تنتظر الفحص.` : `Receipts for ${formatIQD(ours.waiting_iqd)} still wait to be checked.`);
    }
    if (ours.refused_iqd > 0) {
      lines.push(ar ? `انرفضت وصولات بـ ${formatIQD(ours.refused_iqd)}: شوفها مرة ثانية.` : `Receipts for ${formatIQD(ours.refused_iqd)} were refused: look at them again.`);
    }
    if (gap > ours.waiting_iqd + ours.refused_iqd) lines.push(ar ? "اكو احد دفع وما دز وصل." : "Someone paid and sent no receipt.");
  } else {
    lines.push(ar ? `بالتطبيقات أقل من هنا بـ ${formatIQD(-gap)}.` : `${formatIQD(-gap)} less in the apps than here.`);
    lines.push(
      ar ? "يمكن وصل مو حقيقي، أو الفلوس وصلت بيوم ثاني: افحص وصولات هذا اليوم." : "A receipt may not be real, or its money came on another day: check this day's receipts.",
    );
  }
  return lines.join(" ");
}

export function closeRefusal(error: { code?: string; message?: string } | null): { status: number; error: string } | null {
  if (error?.code === "P0001" && error.message === "close_day_not_yet") return { status: 400, error: "That day is not here yet" };
  if (error?.code === "42501") return { status: 403, error: "Your login cannot close a day" };
  return null;
}
