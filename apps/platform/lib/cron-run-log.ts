import { createSupabaseServiceClient } from "@/lib/supabase-server";

/**
 * Write a scheduled job's run to cron_last_runs, which the console's hourly
 * check reads (audit round 5, WJ-R4-02: Sentry's cron monitors are off while
 * its error quota is used up). A write the database refuses is logged; it
 * does not turn a finished job into a failed one.
 */
export async function recordCronRun(job: { slug: string; everyMinutes: number }, ok: boolean, message: string | null): Promise<void> {
    const { error } = await createSupabaseServiceClient().rpc("record_cron_run", {
        _job: job.slug,
        _ok: ok,
        _message: message ?? undefined,
        _every_seconds: job.everyMinutes * 60,
    });
    if (error) console.error(`cron_last_runs: could not record ${job.slug}: ${error.message}`);
}
