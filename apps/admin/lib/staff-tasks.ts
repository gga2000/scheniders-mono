import { z } from "zod";

/*
 * Tasks a super admin gives a staff member on My work (round 2, Ali 16 Dec
 * 2026). The table and its rules live in the database (staff_tasks,
 * 20261216041000_staff_tasks.sql); these are the shapes at the edge.
 */

const id = z.string().uuid();

export const staffTaskSchema = z.object({
  id,
  title: z.string(),
  note: z.string().nullable(),
  from_id: id,
  from_name: z.string(),
  tenant_id: id.nullable(),
  business_name: z.string().nullable(),
  display_id: z.number().int().nullable(),
  due_at: z.string().nullable(),
  created_at: z.string(),
  done_at: z.string().nullable(),
  late: z.boolean(),
});

export const staffTasksSchema = z.object({
  open: z.array(staffTaskSchema),
  done: z.array(staffTaskSchema),
  /** Open tasks per active staff member, by their id. */
  team: z.record(z.string(), z.number().int().min(0)),
});

export type StaffTask = z.infer<typeof staffTaskSchema>;
export type StaffTasks = z.infer<typeof staffTasksSchema>;

export const TASK_TITLE_MAX = 200;
export const TASK_NOTE_MAX = 1000;

export const giveTaskSchema = z.object({
  to: id,
  title: z.string().trim().min(1, "Write the task.").max(TASK_TITLE_MAX, "Keep the task under 200 letters."),
  note: z.string().max(TASK_NOTE_MAX).nullable().optional(),
  tenant_id: id.nullable().optional(),
  due_at: z.string().datetime({ offset: true }).nullable().optional(),
});
export type GiveTask = z.infer<typeof giveTaskSchema>;

export const tickTaskSchema = z.object({ done: z.boolean() });

const REFUSALS: Record<string, { status: number; error: string }> = {
  task_needs_words: { status: 400, error: "Write the task." },
  task_too_long: { status: 400, error: "Keep the task under 200 letters." },
  task_person_not_found: { status: 404, error: "That person is not on the team any more." },
  task_shop_not_found: { status: 404, error: "That shop was not found." },
  task_time_out_of_range: { status: 400, error: "Pick a time within the next 90 days." },
  repeat_day_missing: { status: 400, error: "Pick the day and the time." },
  repeat_not_found: { status: 404, error: "This task was already stopped." },
  task_not_found: { status: 404, error: "This task was taken back." },
  task_not_yours: { status: 403, error: "Only the person it is for, or who gave it, can tick it off." },
};

/** What the database's refusal means for the person, or null for a real failure. */
export function taskRefusal(error: { code?: string; message?: string } | null): { status: number; error: string } | null {
  if (!error?.message) return null;
  if (error.code === "42501") return { status: 403, error: "You are not allowed to do this." };
  return REFUSALS[error.message] ?? null;
}
