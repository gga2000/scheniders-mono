import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { HOURLY_RUN_MS, hourlyJobSchema, jobKey, jobLabel, jobProblems, longestWaitMs, jobRunSchema, vercelJobProblems, type JobRun, type VercelRun } from "./hourly-jobs";
import { pauseLiftOverdue } from "./tenant-pause";

/*
 * Round 13 (Reliability new 3): the lift of ended pauses and the lead score
 * refresh run in the database each hour, and a failure reached only the
 * database log. The staff bell now reads their newest runs; these are the
 * rules it reads them by, and the schedules they assume.
 */

const MIGRATIONS_DIR = path.resolve(__dirname, "../../../packages/supabase/migrations");

/** The schedule pg_cron last got for `job`, as the migrations leave it; null once unscheduled. */
function schedule(job: string): string | null {
  const scheduled = new RegExp(`cron\\.schedule\\(\\s*'${job}'\\s*,\\s*'([^']+)'`, "g");
  const unscheduled = new RegExp(`cron\\.unschedule\\(\\s*'${job}'`);
  let found: string | null = null;
  for (const file of readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith(".sql")).sort()) {
    const sql = readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
    if (unscheduled.test(sql)) found = null;
    for (const match of sql.matchAll(scheduled)) found = match[1];
  }
  return found;
}

const NOW = Date.parse("2026-11-17T14:40:00Z");
const minutesAgo = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();
let nextJobId = 1;
const run = (jobname: string | null, minutes: number | null, status = "succeeded", jobid = nextJobId++): JobRun => ({
  jobid,
  jobname,
  last_start: minutes === null ? null : minutesAgo(minutes),
  last_status: minutes === null ? null : status,
  last_message: minutes === null ? null : status === "failed" ? "ERROR: division by zero" : "1 row",
});

describe("the hourly jobs' schedules", () => {
  it.each(hourlyJobSchema.options)("%s runs once an hour, so a run older than the window means it stopped", (job) => {
    expect(schedule(job)).toMatch(/^[0-5]?\d \* \* \* \*$/);
  });

  it("allows an hour and a few minutes for the run itself", () => {
    expect(HOURLY_RUN_MS).toBeGreaterThan(60 * 60_000);
    expect(HOURLY_RUN_MS).toBeLessThanOrEqual(70 * 60_000);
  });

  it("gives an ended pause the same window before it counts as not lifted", () => {
    expect(pauseLiftOverdue(minutesAgo(60), NOW)).toBe(false);
    expect(pauseLiftOverdue(new Date(NOW - HOURLY_RUN_MS - 1).toISOString(), NOW)).toBe(true);
  });
});

describe("jobProblems", () => {
  it("is empty while each job ran within the hour", () => {
    expect(jobProblems([run("lift-ended-pauses", 19), run("refresh-lead-scores", 13)], NOW)).toEqual([]);
  });

  it("names a job whose newest run failed, with when it ran", () => {
    expect(jobProblems([run("lift-ended-pauses", 19), run("refresh-lead-scores", 13, "failed")], NOW)).toEqual([
      { job: "refresh-lead-scores", problem: "failed", last_run: minutesAgo(13), message: "ERROR: division by zero" },
    ]);
  });

  it("names a job with no run within the hour, or none at all", () => {
    expect(jobProblems([run("lift-ended-pauses", 79), run("refresh-lead-scores", null)], NOW)).toEqual([
      { job: "lift-ended-pauses", problem: "stopped", last_run: minutesAgo(79), message: null },
      { job: "refresh-lead-scores", problem: "stopped", last_run: null, message: null },
    ]);
  });

  // R3-WH-02: every other active job is watched for a failed newest run,
  // whatever its schedule; how long ago it ran is not judged.
  it("names any other job whose newest run failed, and passes over one that succeeded or is running", () => {
    expect(
      jobProblems(
        [
          run("lift-ended-pauses", 19),
          run("refresh-lead-scores", 13),
          run("promote-abandoned-carts", 1, "failed"),
          run("support-weekly-report", 3 * 24 * 60),
          run("support-late-alert", 0, "running"),
          run("never-ran", null),
        ],
        NOW,
      ),
    ).toEqual([{ job: "promote-abandoned-carts", problem: "failed", last_run: minutesAgo(1), message: "ERROR: division by zero" }]);
  });

  // Order audit F7: the job that turns unfinished checkouts into leads could
  // stop for three days and no one was told.
  it("names any other job that missed its own schedule", () => {
    const hourly = [run("lift-ended-pauses", 19), run("refresh-lead-scores", 13)];
    const at = (jobname: string, schedule: string, minutes: number) => ({ ...run(jobname, minutes), schedule });
    expect(jobProblems([...hourly, at("promote-abandoned-carts", "* * * * *", 60), at("check-order-sla", "12,42 * * * *", 60)], NOW)).toEqual([
      { job: "promote-abandoned-carts", problem: "stopped", last_run: minutesAgo(60), message: null },
    ]);
    // A weekly report six days ago, and a daytime job over its night, are in time.
    expect(jobProblems([...hourly, at("support-weekly-report", "0 7 * * 0", 6 * 24 * 60), at("ads-low-stock", "20 6-18 * * *", 13 * 60)], NOW)).toEqual([]);
    // Never ran, or a schedule nobody here can read: not judged.
    expect(jobProblems([...hourly, { ...run("new-job", null), schedule: "* * * * *" }, at("odd", "@reboot", 9999)], NOW)).toEqual([]);
  });

  it.each([
    ["* * * * *", 1],
    ["*/10 * * * *", 10],
    ["7-59/15 * * * *", 15],
    ["12,42 * * * *", 30],
    ["21 * * * *", 60],
    ["20 6-18 * * *", 12 * 60],
    ["0 6 * * *", 24 * 60],
    ["27 1 * * 0", 7 * 24 * 60],
    ["0 7 * * 7", 7 * 24 * 60],
    ["30 seconds", 0.5],
  ])("reads how long %s can wait", (cron, minutes) => {
    expect(longestWaitMs(cron)).toBe(minutes * 60_000);
  });

  it.each(["0 0 1 * *", "61 * * * *", "@hourly", "* * *", "*/0 * * * *"])("does not guess at %s", (cron) => {
    expect(longestWaitMs(cron)).toBeNull();
  });

  it("names an hourly job once, as an hourly job, when it failed", () => {
    expect(jobProblems([run("lift-ended-pauses", 19, "failed"), run("refresh-lead-scores", 13)], NOW)).toEqual([
      { job: "lift-ended-pauses", problem: "failed", last_run: minutesAgo(19), message: "ERROR: division by zero" },
    ]);
    expect(jobLabel("lift-ended-pauses")).toBe("The pause lift");
    expect(jobLabel("promote-abandoned-carts")).toBe("The database job promote-abandoned-carts");
  });

  // pg_cron allows a job with no name (cron.job.jobname is nullable): one
  // such job threw on the row's parse and stopped the whole check each hour.
  it("reads a job with no name, and names it by its jobid when its newest run failed", () => {
    const rows = [
      { jobid: 1, jobname: "lift-ended-pauses", last_start: minutesAgo(19), last_status: "succeeded", last_message: "1 row" },
      { jobid: 2, jobname: "refresh-lead-scores", last_start: minutesAgo(13), last_status: "succeeded", last_message: "1 row" },
      { jobid: 12, jobname: null, last_start: minutesAgo(2), last_status: "failed", last_message: "ERROR: relation does not exist" },
      { jobid: 13, jobname: null, last_start: minutesAgo(2), last_status: "succeeded", last_message: "1 row" },
    ];
    const runs = z.array(jobRunSchema).parse(rows);
    expect(jobProblems(runs, NOW)).toEqual([
      { job: "#12", problem: "failed", last_run: minutesAgo(2), message: "ERROR: relation does not exist" },
    ]);
    expect(jobKey(runs[2])).toBe("#12");
    expect(jobKey(runs[0])).toBe("lift-ended-pauses");
    expect(jobLabel("#12")).toBe("The database job with no name (jobid 12)");
  });

  it("names a job pg_cron does not have", () => {
    expect(jobProblems([run("lift-ended-pauses", 19)], NOW)).toEqual([
      { job: "refresh-lead-scores", problem: "not_scheduled", last_run: null, message: null },
    ]);
  });
});

/*
 * Round 14 (Reliability new 4) sent a failed run to Sentry from the staff bell,
 * so only while a console was open, and a stopped job never. Vercel's
 * scheduler now runs the check each hour (vercel.json `crons`, 23 Nov), after
 * both jobs have had their run.
 */
describe("the scheduled check's time", () => {
  const vercel = JSON.parse(readFileSync(path.resolve(__dirname, "../vercel.json"), "utf8")) as {
    crons?: { path: string; schedule: string }[];
  };
  const entry = vercel.crons?.find((cron) => cron.path === "/api/cron/hourly-jobs");

  it("runs once an hour", () => {
    expect(entry?.schedule).toMatch(/^[0-5]?\d \* \* \* \*$/);
  });

  it.each(hourlyJobSchema.options)("comes at least 5 minutes after %s, so it reads that hour's run", (job) => {
    const jobMinute = Number(schedule(job)?.split(" ")[0]);
    const checkMinute = Number(entry?.schedule.split(" ")[0]);
    expect(checkMinute - jobMinute).toBeGreaterThanOrEqual(5);
  });
});

describe("vercelJobProblems (WJ-R4-02)", () => {
  const vrun = (job: string, minutes: number, everyMinutes: number, status: "ok" | "failed" = "ok"): VercelRun => ({
    job,
    last_run_at: minutesAgo(minutes),
    last_ok_at: status === "ok" ? minutesAgo(minutes) : minutesAgo(minutes + 600),
    last_status: status,
    last_message: status === "failed" ? "db down" : null,
    every_seconds: everyMinutes * 60,
  });

  it("is empty while each job ran inside two intervals and a quarter of an hour", () => {
    expect(vercelJobProblems([vrun("prime-sync", 4, 5), vrun("backup", 1400, 1440), vrun("billing-lock", 130, 60)], NOW)).toEqual([]);
  });

  it("names a job whose newest run failed, with what it said", () => {
    expect(vercelJobProblems([vrun("billing-lock", 20, 60, "failed")], NOW)).toEqual([
      { job: "vercel:billing-lock", problem: "failed", last_run: minutesAgo(20), message: "db down" },
    ]);
  });

  it("names a job that stopped, by its last good run", () => {
    expect(vercelJobProblems([vrun("prime-sync", 26, 5)], NOW)).toEqual([
      { job: "vercel:prime-sync", problem: "stopped", last_run: minutesAgo(26), message: null },
    ]);
    expect(vercelJobProblems([vrun("backup", 3200, 1440)], NOW)).toHaveLength(1);
  });

  it("names the copy outside Supabase after one skipped night, not after a late one", () => {
    expect(vercelJobProblems([vrun("outside-copy", 29 * 60, 1440)], NOW)).toEqual([]);
    expect(vercelJobProblems([vrun("outside-copy", 31 * 60, 1440)], NOW)).toEqual([
      { job: "vercel:outside-copy", problem: "stopped", last_run: minutesAgo(31 * 60), message: null },
    ]);
    expect(jobLabel("vercel:outside-copy")).toBe("The nightly copy outside Supabase");
  });

  it("labels a platform job by its slug", () => {
    expect(jobLabel("vercel:prime-sync")).toBe("The scheduled job prime-sync");
  });
});
