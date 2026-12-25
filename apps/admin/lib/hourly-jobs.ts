import { z } from "zod";
import type { ConsoleLang } from "@/lib/console-lang";

/**
 * The console's hourly pg_cron jobs, by the name pg_cron runs them under.
 * These are watched for a missed run too; every other active job is watched
 * for a failed one (jobProblems).
 * Each runs once an hour (hourly-jobs.test.ts ties this to the schedules in
 * packages/supabase/migrations).
 */
export const hourlyJobSchema = z.enum(["lift-ended-pauses", "refresh-lead-scores"]);
export type HourlyJob = z.infer<typeof hourlyJobSchema>;

/** Each job as staff read it. */
export const HOURLY_JOBS: Record<HourlyJob, string> = {
  "lift-ended-pauses": "The pause lift",
  "refresh-lead-scores": "The lead score refresh",
};

const HOURLY_JOBS_AR: Record<HourlyJob, string> = {
  "lift-ended-pauses": "شغلة رفع الإيقاف",
  "refresh-lead-scores": "شغلة تحديث نقاط العملاء",
};

/** An hour between runs, and five minutes of slack for the run itself. */
export const HOURLY_RUN_MS = 65 * 60 * 1000;

/** Whether `job` is one of the hourly jobs, which are also watched for stopping. */
export function isHourlyJob(job: string): job is HourlyJob {
  return hourlyJobSchema.safeParse(job).success;
}

/** How a job with no name is keyed: `#` and its pg_cron jobid. */
const UNNAMED_JOB = /^#(\d+)$/;

/**
 * A job as JobProblem keys it: its pg_cron name, or `#<jobid>` for a job
 * scheduled without one (cron.job.jobname is nullable: cron.schedule with no
 * name makes such a job).
 */
export function jobKey(run: Pick<JobRun, "jobid" | "jobname">): string {
  return run.jobname ?? `#${run.jobid}`;
}

/** How a platform (Vercel) cron job is keyed in JobProblem: this prefix and its slug. */
export const VERCEL_JOB_PREFIX = "vercel:";

/**
 * The nightly copy of everything outside Supabase (.github/workflows/nightly-copy.yml).
 * It runs on GitHub, which may skip a night without a word, and reports itself
 * the way a platform job does.
 */
const OUTSIDE_COPY = "outside-copy";
const OUTSIDE_COPY_LABEL: Record<ConsoleLang, string> = { en: "The nightly copy outside Supabase", ar: "النسخة الليلية خارج سوبابيس" };
/** One skipped night is already named: a day, and six hours because GitHub starts its jobs late at busy times. */
const OUTSIDE_COPY_LATE_MS = 30 * 60 * 60 * 1000;

/** Whether `job` is a platform cron job (vercelJobProblems) rather than a database one. */
export function isVercelJob(job: string): boolean {
  return job.startsWith(VERCEL_JOB_PREFIX);
}

/** A job's name as staff read it: an hourly job by what it does, any other by its pg_cron name, or its jobid when it has no name. */
export function jobLabel(job: string, lang: ConsoleLang = "en"): string {
  const ar = lang === "ar";
  if (job === `${VERCEL_JOB_PREFIX}${OUTSIDE_COPY}`) return OUTSIDE_COPY_LABEL[lang];
  if (isVercelJob(job)) return `${ar ? "الشغلة المجدولة" : "The scheduled job"} ${job.slice(VERCEL_JOB_PREFIX.length)}`;
  if (isHourlyJob(job)) return ar ? HOURLY_JOBS_AR[job] : HOURLY_JOBS[job];
  const unnamed = UNNAMED_JOB.exec(job);
  if (ar) return unnamed ? `شغلة بقاعدة البيانات بلا اسم (jobid ${unnamed[1]})` : `شغلة قاعدة البيانات ${job}`;
  return unnamed ? `The database job with no name (jobid ${unnamed[1]})` : `The database job ${job}`;
}

/** One row of staff_cron_latest_runs: an active pg_cron job's newest run. */
export const jobRunSchema = z.object({
  /** pg_cron's id for the job (cron.job.jobid). */
  jobid: z.number().int(),
  /** Null for a job scheduled without a name: one such job must not stop the whole check. */
  jobname: z.string().nullable(),
  last_start: z.string().nullable(),
  last_status: z.string().nullable(),
  last_message: z.string().nullable(),
});
export type JobRun = z.infer<typeof jobRunSchema>;

export const jobProblemSchema = z.object({
  /** The pg_cron job (jobKey): an hourly job, or any other active job whose newest run failed. */
  job: z.string(),
  /** failed: its newest run failed. stopped: no run within the hour. not_scheduled: pg_cron has no such active job. */
  problem: z.enum(["failed", "stopped", "not_scheduled"]),
  /** When its newest run started; null when it never ran. */
  last_run: z.string().nullable(),
  /** What a failed run said (its first 300 characters); null otherwise. */
  message: z.string().nullable(),
});
export type JobProblem = z.infer<typeof jobProblemSchema>;

/**
 * What is wrong with the database's scheduled jobs, from each active job's
 * newest run (`runs`: every active pg_cron job). A failed run undoes all its
 * work (the lead score refresh) or is tried again next time; either way staff
 * hear of it here instead of only in the database log, with what the run said.
 *
 * The hourly jobs are also named when they stopped or are not scheduled.
 * Every other job is named when its newest run failed (R3-WH-02: only the
 * two hourly jobs were watched, so a broken abandoned-cart promote, which
 * runs every minute, would have shown only in cron.job_run_details). Their
 * schedules run from every minute to weekly, so a missed run is not judged
 * here. A job with no name is named by its jobid (jobKey).
 */
export function jobProblems(runs: readonly JobRun[], nowMs: number): JobProblem[] {
  const hourly = hourlyJobSchema.options.flatMap((job): JobProblem[] => {
    const run = runs.find((r) => r.jobname === job);
    if (!run) return [{ job, problem: "not_scheduled", last_run: null, message: null }];
    if (run.last_status === "failed") return [{ job, problem: "failed", last_run: run.last_start, message: run.last_message }];
    if (!run.last_start || nowMs - Date.parse(run.last_start) > HOURLY_RUN_MS) {
      return [{ job, problem: "stopped", last_run: run.last_start, message: null }];
    }
    return [];
  });
  const others = runs.flatMap((run): JobProblem[] =>
    !isHourlyJob(jobKey(run)) && run.last_status === "failed"
      ? [{ job: jobKey(run), problem: "failed", last_run: run.last_start, message: run.last_message }]
      : [],
  );
  return [...hourly, ...others];
}

/** One row of staff_vercel_cron_runs: a platform cron job's newest run (cron_last_runs). */
export const vercelRunSchema = z.object({
  job: z.string(),
  last_run_at: z.string(),
  last_ok_at: z.string().nullable(),
  last_status: z.enum(["ok", "failed"]),
  last_message: z.string().nullable(),
  /** How often the job is meant to run, as the platform wrote it with the run. */
  every_seconds: z.number().int().positive(),
});
export type VercelRun = z.infer<typeof vercelRunSchema>;

/** Two missed runs and a quarter of an hour, before a platform job counts as stopped. */
const VERCEL_GRACE_MS = 15 * 60 * 1000;

/**
 * What is wrong with the platform's Vercel cron jobs (WJ-R4-02: their Sentry
 * monitors are off while the error quota is used up). Each job writes its
 * newest run when it ends (cron_last_runs); a job is named when that run
 * failed, or when no run came for twice its interval plus a quarter of an
 * hour. A job that has never written a row is not known here. The outside
 * copy is named after one missed night.
 */
export function vercelJobProblems(runs: readonly VercelRun[], nowMs: number): JobProblem[] {
  return runs.flatMap((run): JobProblem[] => {
    const job = `${VERCEL_JOB_PREFIX}${run.job}`;
    if (run.last_status === "failed") return [{ job, problem: "failed", last_run: run.last_run_at, message: run.last_message }];
    const lateAfter = run.job === OUTSIDE_COPY ? OUTSIDE_COPY_LATE_MS : 2 * run.every_seconds * 1000 + VERCEL_GRACE_MS;
    if (nowMs - Date.parse(run.last_run_at) > lateAfter) {
      return [{ job, problem: "stopped", last_run: run.last_ok_at ?? run.last_run_at, message: null }];
    }
    return [];
  });
}
