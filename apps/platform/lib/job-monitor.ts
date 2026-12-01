import * as Sentry from "@sentry/nextjs";
import { NextResponse } from "next/server";
import { recordCronRun } from "@/lib/cron-run-log";

/**
 * Sentry cron monitors for every scheduled job.
 *
 * Each run sends one check-in (ok or error, with its duration). Sentry knows
 * the schedule, so it also opens an issue when a run never happens: a Vercel
 * cron that stopped firing, a QStash schedule that was deleted, or a run that
 * Vercel killed at maxDuration before it could report.
 *
 * Sentry creates or updates the monitor from `monitorConfig` on the first
 * check-in, so the schedule lives here, in code, next to vercel.json.
 * `job-monitor.test.ts` fails when the two drift apart.
 */
export interface CronMonitor {
    slug: string;
    /** Crontab, UTC, exactly as in vercel.json (or the QStash schedule). */
    schedule: string;
    /** Minutes a run may start late before Sentry calls it missed. */
    checkinMargin: number;
    /** Minutes a run may take; matches the route's maxDuration, rounded up. */
    maxRuntime: number;
    /** Consecutive failed runs before an issue opens. Frequent jobs tolerate one blip. */
    failureIssueThreshold: number;
    /** Minutes between runs. Written with each run so the console can tell a job has stopped (cron_last_runs). */
    everyMinutes: number;
}

const daily = (slug: string, schedule: string, maxRuntime: number, everyMinutes = 24 * 60): CronMonitor => ({
    slug,
    schedule,
    checkinMargin: 30,
    maxRuntime,
    failureIssueThreshold: 1,
    everyMinutes,
});

const frequent = (slug: string, schedule: string, maxRuntime: number, everyMinutes: number): CronMonitor => ({
    slug,
    schedule,
    checkinMargin: 5,
    maxRuntime,
    failureIssueThreshold: 2,
    everyMinutes,
});

export const CRON_MONITORS = {
    backup: daily("backup", "0 0 * * *", 5),
    waseetSync: daily("waseet-sync", "0 12 * * *", 1),
    billingLock: frequent("billing-lock", "17 * * * *", 1, 60),
    subscriptionRenew: daily("subscription-renew", "0 3 * * *", 1),
    cleanupDeletedOrders: daily("cleanup-deleted-orders", "0 1 * * *", 5),
    abandonedCartRecovery: frequent("abandoned-cart-recovery", "*/10 * * * *", 1, 10),
    metaAdsSync: daily("meta-ads-sync", "30 3 * * *", 1),
    // Ali's QStash schedule (Upstash console), every 5 minutes. Not in vercel.json.
    metaAdsSyncQstash: frequent("meta-ads-sync-qstash", "*/5 * * * *", 1, 5),
    primeSync: frequent("prime-sync", "*/5 * * * *", 1, 5),
    waseetLocations: daily("waseet-locations", "0 3 * * 1", 5, 7 * 24 * 60),
    qiAutoRefill: frequent("qi-auto-refill", "*/10 * * * *", 2, 10),
    whatsappWatch: frequent("whatsapp-watch", "*/15 * * * *", 1, 15),
    supportFilesCleanup: daily("support-files-cleanup", "40 1 * * *", 1),
} as const satisfies Record<string, CronMonitor>;

/** Paths in vercel.json, for the drift test. QStash-only monitors map to null. */
export const VERCEL_CRON_PATHS: Record<keyof typeof CRON_MONITORS, string | null> = {
    backup: "/api/cron/backup",
    waseetSync: "/api/cron/waseet-sync",
    billingLock: "/api/cron/billing-lock",
    subscriptionRenew: "/api/cron/subscription-renew",
    cleanupDeletedOrders: "/api/cron/cleanup-deleted-orders",
    abandonedCartRecovery: "/api/cron/abandoned-cart-recovery",
    metaAdsSync: "/api/cron/meta-ads-sync",
    metaAdsSyncQstash: null,
    primeSync: "/api/cron/prime-sync",
    waseetLocations: "/api/cron/waseet-locations",
    qiAutoRefill: "/api/cron/qi-auto-refill",
    whatsappWatch: "/api/cron/whatsapp-watch",
    supportFilesCleanup: "/api/cron/support-files-cleanup",
};

/** A route handler: the request first, then Next's route context for dynamic segments. */
type Handler<A extends [Request, ...unknown[]]> = (...args: A) => Promise<Response>;

/** The `error` field our job routes put in a failed JSON response, if any. */
async function failureDetail(response: Response): Promise<string> {
    const text = await response.clone().text();
    try {
        const body: unknown = JSON.parse(text);
        if (body && typeof body === "object" && "error" in body) {
            const { error } = body as { error: unknown };
            return typeof error === "string" ? error : JSON.stringify(error);
        }
    } catch {
        // Not JSON: the raw text is the detail.
    }
    return text.slice(0, 500);
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/**
 * The kind of failure a detail describes: its first line with ids and numbers
 * blanked. "order 4261107005 not found" and "order 4261102017 not found" are
 * one kind; "db down" in the same job is another, so it opens its own issue
 * and alerts even when an older issue of that job was archived.
 */
export function failureKind(detail: string): string {
    const firstLine = detail.split("\n", 1)[0] ?? "";
    const kind = firstLine.replace(UUID, "<id>").replace(/\d+/g, "#").trim().slice(0, 120);
    return kind === "" ? "no detail" : kind;
}

/**
 * Report a job run that ended in a 5xx or a throw as a Sentry issue, grouped
 * per job and failure kind, so one broken job is one issue per cause, not one
 * per run. Returns whether the run counts as failed.
 */
async function reportRun(job: string, response: Response): Promise<boolean> {
    if (response.status < 500) return false;
    const detail = await failureDetail(response);
    Sentry.captureMessage(`Job ${job} failed (HTTP ${response.status}): ${detail}`, {
        level: "error",
        tags: { job },
        fingerprint: ["job-failed", job, String(response.status), failureKind(detail)],
    });
    return true;
}

/**
 * Wrap a scheduled job's route handler: check in with Sentry after every
 * authorised run and raise an issue when it fails. A 401 is a caller that
 * failed authentication (a probe, not a run), so it sends no check-in.
 */
export function withCronMonitor<A extends [Request, ...unknown[]]>(monitor: CronMonitor, handler: Handler<A>): Handler<A> {
    const monitorConfig = {
        schedule: { type: "crontab" as const, value: monitor.schedule },
        checkinMargin: monitor.checkinMargin,
        maxRuntime: monitor.maxRuntime,
        timezone: "Etc/UTC",
        failureIssueThreshold: monitor.failureIssueThreshold,
        recoveryThreshold: 1,
    };
    return async (...args) => {
        const started = Date.now();
        const checkIn = (status: "ok" | "error") =>
            Sentry.captureCheckIn(
                { monitorSlug: monitor.slug, status, duration: (Date.now() - started) / 1000 },
                monitorConfig,
            );
        let response: Response;
        try {
            response = await handler(...args);
        } catch (err) {
            Sentry.captureException(err, { tags: { job: monitor.slug } });
            checkIn("error");
            await recordCronRun(monitor, false, err instanceof Error ? err.message : String(err));
            await Sentry.flush(2000);
            throw err;
        }
        if (response.status === 401) return response;
        const failed = await reportRun(monitor.slug, response);
        checkIn(failed ? "error" : "ok");
        await recordCronRun(monitor, !failed, failed ? await failureDetail(response) : null);
        // Serverless: send before the function freezes, or the check-in is lost.
        await Sentry.flush(2000);
        return response;
    };
}

/** The answers notConfigured made: withFailureReport passes them over. */
const setupStateAnswers = new WeakSet<Response>();
/** The setup states this server instance has already logged. */
const setupStatesSaid = new Set<string>();

/**
 * The 503 of a public endpoint whose secret or key is not set on this server
 * (a webhook before its signing key is configured). That is a setup state,
 * not a failed run: anyone can call the address, so reporting it per call
 * would let a stranger fill Sentry and hold the function for each flush. It
 * is logged once per server instance (console.error, so Sentry still hears
 * of it once), as the console's cron guard does (apps/admin/lib/cron-auth.ts),
 * and withFailureReport sends nothing for it. The caller still gets the 503,
 * so a real sender such as Qi keeps retrying until the key is set.
 */
export function notConfigured(logLine: string, body: { error: string }): Response {
    if (!setupStatesSaid.has(logLine)) {
        setupStatesSaid.add(logLine);
        console.error(logLine);
    }
    const response = NextResponse.json(body, { status: 503 });
    setupStateAnswers.add(response);
    return response;
}

/**
 * For endpoints with no fixed schedule (webhooks from Prime and Interakt,
 * QStash messages sent per order, and every app route handler): raise an
 * issue on a 5xx or a throw, without a cron monitor. A handler that catches
 * its own error and answers 500 is invisible to Next's onRequestError, so
 * this is what makes those failures reach Sentry. A setup state's 503
 * (notConfigured) is not a failure and raises nothing.
 */
export function withFailureReport<A extends [Request, ...unknown[]]>(job: string, handler: Handler<A>): Handler<A> {
    return async (...args) => {
        let response: Response;
        try {
            response = await handler(...args);
        } catch (err) {
            Sentry.captureException(err, { tags: { job } });
            await Sentry.flush(2000);
            throw err;
        }
        if (setupStateAnswers.has(response)) return response;
        if (await reportRun(job, response)) await Sentry.flush(2000);
        return response;
    };
}
