import { z } from "zod";
import type { ConsoleLang } from "@/lib/console-lang";
import { TASK_NOTE_MAX, TASK_TITLE_MAX } from "@/lib/staff-tasks";

/*
 * Tasks that repeat (admin app round 1, Ali 24 Dec 2026): a super admin
 * writes a daily, weekly or monthly job once and a task lands on the
 * person's My work on its day. The table and its rules live in the database
 * (staff_task_repeats, 20261224172700); these are the shapes at the edge.
 */

const id = z.string().uuid();
/** Baghdad wall clock, "10:00". */
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Pick a time.");

export const REPEAT_EVERY = ["day", "week", "month"] as const;
export type RepeatEvery = (typeof REPEAT_EVERY)[number];

export const staffRepeatSchema = z.object({
  id,
  title: z.string(),
  note: z.string().nullable(),
  every: z.enum(REPEAT_EVERY),
  /** 0 is Sunday. */
  weekday: z.number().int().min(0).max(6).nullable(),
  monthday: z.number().int().min(1).max(31).nullable(),
  at: clock,
  to_id: id,
  to_name: z.string(),
  /** False once the person's access was removed: the job waits. */
  to_active: z.boolean(),
  last_done_at: z.string().nullable(),
});
export type StaffRepeat = z.infer<typeof staffRepeatSchema>;
export const staffRepeatsSchema = z.array(staffRepeatSchema);

export const addRepeatSchema = z
  .object({
    to: id,
    title: z.string().trim().min(1, "Write the task.").max(TASK_TITLE_MAX, "Keep the task under 200 letters."),
    note: z.string().max(TASK_NOTE_MAX).nullable().optional(),
    every: z.enum(REPEAT_EVERY),
    weekday: z.number().int().min(0).max(6).nullable().optional(),
    monthday: z.number().int().min(1).max(31).nullable().optional(),
    at: clock,
  })
  .refine((r) => r.every !== "week" || typeof r.weekday === "number", "Pick the day of the week.")
  .refine((r) => r.every !== "month" || typeof r.monthday === "number", "Pick the day of the month.");
export type AddRepeat = z.infer<typeof addRepeatSchema>;

/** The days by number (0 is Sunday), as staff say them. */
export const WEEKDAYS: ReadonlyArray<{ en: string; ar: string }> = [
  { en: "Sunday", ar: "الأحد" },
  { en: "Monday", ar: "الاثنين" },
  { en: "Tuesday", ar: "الثلاثاء" },
  { en: "Wednesday", ar: "الأربعاء" },
  { en: "Thursday", ar: "الخميس" },
  { en: "Friday", ar: "الجمعة" },
  { en: "Saturday", ar: "السبت" },
];

/** The week as Iraq lives it: Saturday first. */
export const WEEK_ORDER = [6, 0, 1, 2, 3, 4, 5] as const;

/** "Every Sunday at 10:00", «كل أحد الساعة 10:00». */
export function repeatWords(repeat: Pick<StaffRepeat, "every" | "weekday" | "monthday" | "at">, lang: ConsoleLang): string {
  const ar = lang === "ar";
  if (repeat.every === "week" && repeat.weekday !== null) {
    const day = WEEKDAYS[repeat.weekday];
    return ar ? `كل ${day.ar} الساعة ${repeat.at}` : `Every ${day.en} at ${repeat.at}`;
  }
  if (repeat.every === "month" && repeat.monthday !== null) {
    const last = repeat.monthday === 31;
    if (last) return ar ? `آخر يوم بكل شهر الساعة ${repeat.at}` : `Last day of every month at ${repeat.at}`;
    return ar ? `يوم ${repeat.monthday} من كل شهر الساعة ${repeat.at}` : `Day ${repeat.monthday} of every month at ${repeat.at}`;
  }
  return ar ? `كل يوم الساعة ${repeat.at}` : `Every day at ${repeat.at}`;
}
