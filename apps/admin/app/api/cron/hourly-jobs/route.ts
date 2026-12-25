import * as Sentry from "@sentry/nextjs";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { checkAlerts } from "@/lib/alert-check";
import { checkBilling, type MissedBilling } from "@/lib/billing-check";
import { requireCronAuth } from "@/lib/cron-auth";
import { checkCustomWhatsappAge, type WaitingCustomWa } from "@/lib/custom-whatsapp-age";
import { checkHourlyJobs } from "@/lib/hourly-check";
import { isHourlyJob, isVercelJob, type JobProblem } from "@/lib/hourly-jobs";
import { checkMoney, moneyFaultsByKind, MONEY_PROBLEM_WORDS } from "@/lib/money-check";
import { MAX_TRIES, removeDeletedShopFiles } from "@/lib/shop-delete-files";

/** Order numbers and ids per money issue sent: enough to start from, small enough for one event. */
const MONEY_REFS_SENT = 20;

/** Files of deleted shops removed per hourly run; more wait for the next hour. */
const DELETED_SHOP_FILES_PER_RUN = 2000;

/** What Sentry's issue says, by problem. */
const PROBLEM_WORDS: Record<JobProblem["problem"], string> = {
  failed: "failed",
  stopped: "has not run within the hour",
  not_scheduled: "is not scheduled",
};

/**
 * GET /api/cron/hourly-jobs: for Vercel's scheduler, once an hour after the
 * database's hourly jobs have run (:21 and :27; hourly-jobs.test.ts keeps it
 * at least 5 minutes after both). Every problem the staff bell
 * would show goes to Sentry, one issue per job and problem, one event per
 * hour while it lasts: a failed run of any active database job with what it
 * said (R3-WH-02), an hourly job that stopped or was never scheduled, every other
 * database job that missed its own schedule (together, as one issue), paused shops the lift missed, and trials and months
 * the daily renewal job missed (lib/billing-check.ts; round 20: the renewal
 * runs on the platform and its Sentry monitor has never checked in, so a
 * missed run reached no one), and each kind of mismatch the money check finds
 * (lib/money-check.ts; fee audit round 1: nothing re-checked the money), and
 * paid custom WhatsApp messages left waiting over three days on us or on Meta
 * (lib/custom-whatsapp-age.ts; security week E-05), and new-order alerts that
 * reached no phone or computer (lib/alert-check.ts; whole-app audit R-14). It also removes the
 * files of deleted shops that the delete itself did not get to
 * (lib/shop-delete-files.ts), and sends the ones that failed every try.
 * Round 15: the bell sends only failed runs, and
 * only while someone has a console open; it no longer sends at all.
 * Vercel calls it at minute 40 of each hour (vercel.json `crons`, with the
 * project's CRON_SECRET as its bearer token).
 */
export async function GET(request: Request) {
  const refused = requireCronAuth(request);
  if (refused) {
    await Sentry.flush(2000);
    return refused;
  }

  const failed: string[] = [];
  /** One check that throws is said out loud and skipped: the others still report what they found. */
  async function part<T>(name: string, run: Promise<T>, empty: T): Promise<T> {
    try {
      return await run;
    } catch (error) {
      failed.push(name);
      console.error(`Scheduled hourly check failed (${name}):`, error);
      return empty;
    }
  }

  try {
    const supabase = createAdminClient();
    const nowMs = Date.now();
    const [{ pausesNotLifted, jobs }, { trialsNotBilled, renewalsMissed }, moneyIssues, customWaWaiting, alertProblems, deletedShopFiles] = await Promise.all([
      part("jobs", checkHourlyJobs(supabase, nowMs), { pausesNotLifted: [], jobs: [] }),
      part("billing", checkBilling(supabase, nowMs), { trialsNotBilled: [], renewalsMissed: [] }),
      part("money", checkMoney(supabase), []),
      part("custom WhatsApp", checkCustomWhatsappAge(supabase, nowMs), []),
      part("alerts", checkAlerts(supabase, nowMs), []),
      part("deleted shop files", removeDeletedShopFiles(supabase, { limit: DELETED_SHOP_FILES_PER_RUN }), { removed: 0, left: 0, stuck: 0 }),
    ]);
    const moneyGroups = moneyFaultsByKind(moneyIssues);
    // When the database's scheduler itself stops, every job is late at once: one issue, not forty.
    const late = jobs.filter(({ job, problem }) => problem === "stopped" && !isHourlyJob(job) && !isVercelJob(job));
    if (late.length > 0) {
      Sentry.captureException(new Error("Database jobs have stopped running"), {
        fingerprint: ["hourly-job", "stopped", "database"],
        extra: { jobs: late.map(({ job, last_run }) => `${job}, last run ${last_run}`) },
      });
    }
    for (const { job, problem, last_run, message } of jobs) {
      if (late.some((l) => l.job === job)) continue;
      Sentry.captureException(new Error(`${isVercelJob(job) ? "Platform job" : isHourlyJob(job) ? "Hourly job" : "Database job"} ${job} ${isVercelJob(job) && problem === "stopped" ? "has stopped running" : PROBLEM_WORDS[problem]}`), {
        fingerprint: ["hourly-job", problem, job],
        extra: { last_run, message },
      });
    }
    if (pausesNotLifted.length > 0) {
      Sentry.captureException(new Error("Paused shops past their end were not lifted"), {
        fingerprint: ["hourly-pause-not-lifted"],
        extra: { shops: pausesNotLifted.length, tenant_ids: pausesNotLifted.map((shop) => shop.tenant_id) },
      });
    }
    sendMissed("Trials past their end were never billed", "trial", trialsNotBilled);
    sendMissed("Months past their end were not renewed", "month", renewalsMissed);
    for (const { kind, issues } of moneyGroups) {
      Sentry.captureException(new Error(`Money check: ${MONEY_PROBLEM_WORDS[kind]}`), {
        fingerprint: ["money-check", kind],
        extra: {
          issues: issues.length,
          tenant_ids: [...new Set(issues.map((issue) => issue.tenant_id))],
          refs: issues.slice(0, MONEY_REFS_SENT).map((issue) => issue.ref),
        },
      });
    }
    sendWaiting("Custom WhatsApp messages waiting over 3 days for us to submit them", "review", customWaWaiting);
    sendWaiting("Custom WhatsApp messages waiting over 3 days for Meta's answer", "at_meta", customWaWaiting);
    for (const { kind, title, extra } of alertProblems) {
      Sentry.captureException(new Error(title), { fingerprint: ["alerts-not-delivered", kind], extra });
    }
    if (deletedShopFiles.stuck > 0) {
      Sentry.captureException(new Error(`Files of deleted shops failed to delete ${MAX_TRIES} times`), {
        fingerprint: ["deleted-shop-files-stuck"],
        extra: { files: deletedShopFiles.stuck, table: "staff_shop_delete_files" },
      });
    }
    // The function may stop once it answers: send the events first.
    await Sentry.flush(2000);
    // Never a clean answer while a check could not run: Vercel shows the hour as failed.
    if (failed.length > 0) return NextResponse.json({ error: "Some hourly checks could not run", failed }, { status: 500 });
    return NextResponse.json({
      jobs: jobs.length,
      pausesNotLifted: pausesNotLifted.length,
      trialsNotBilled: trialsNotBilled.length,
      renewalsMissed: renewalsMissed.length,
      moneyIssues: moneyGroups.reduce((sum, group) => sum + group.issues.length, 0),
      customWaWaiting: customWaWaiting.length,
      alertProblems: alertProblems.length,
      deletedShopFiles,
    });
  } catch (error) {
    console.error("Scheduled hourly jobs check failed:", error);
    await Sentry.flush(2000);
    return NextResponse.json({ error: "Failed to check the hourly jobs" }, { status: 500 });
  }
}

/** One issue per kind while shops are missed, by id only, with the oldest end. */
function sendMissed(title: string, kind: "trial" | "month", shops: MissedBilling[]) {
  if (shops.length === 0) return;
  Sentry.captureException(new Error(title), {
    fingerprint: ["daily-renewal-missed", kind],
    extra: { shops: shops.length, tenant_ids: shops.map((shop) => shop.tenant_id), oldest_end: shops.map((shop) => shop.due).sort()[0] },
  });
}

/** One issue per wait (on us, on Meta) while requests are past it, by id only, with the oldest wait. */
function sendWaiting(title: string, status: WaitingCustomWa["status"], waiting: WaitingCustomWa[]) {
  const these = waiting.filter((request) => request.status === status);
  if (these.length === 0) return;
  Sentry.captureException(new Error(title), {
    fingerprint: ["custom-whatsapp-waiting", status],
    extra: {
      requests: these.length,
      request_ids: these.map((request) => request.id),
      tenant_ids: [...new Set(these.map((request) => request.tenant_id))],
      oldest_since: these[0].since,
    },
  });
}
