import * as Sentry from "@sentry/nextjs";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireCronAuth } from "@/lib/cron-auth";
import { runSystemChecks } from "@/lib/system-checks";

export const dynamic = "force-dynamic";

/**
 * GET /api/cron/system-status: every 5 minutes (vercel.json `crons`, with
 * the project's CRON_SECRET as its bearer token). One round of checks
 * (lib/system-checks.ts), recorded by system_record_checks, which also
 * sends a push to the super admins when a part turns red (at most once per
 * part per hour) and when it is back. Build plan package 1.
 */
export async function GET(request: Request) {
  const refused = requireCronAuth(request);
  if (refused) {
    await Sentry.flush(2000);
    return refused;
  }

  try {
    const db = createAdminClient();
    const nowMs = Date.now();
    const checks = await runSystemChecks(db, nowMs);
    const { data, error } = await db.rpc("system_record_checks", { p_checks: checks, p_now: new Date(nowMs).toISOString() });
    if (error) throw error;
    return NextResponse.json({ checks: checks.map(({ part, state }) => ({ part, state })), alerts: data });
  } catch (error) {
    // The page shows the gap (no new row); Sentry is told once per failure.
    Sentry.captureException(error, { fingerprint: ["system-status-check"] });
    console.error("Scheduled system status check failed:", error);
    await Sentry.flush(2000);
    return NextResponse.json({ error: "Failed to check the system status" }, { status: 500 });
  }
}
