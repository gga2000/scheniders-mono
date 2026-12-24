// apps/platform/app/api/app/crash/route.ts
//
// The Fermi Android app sending a crash it saved before Android closed it.
// Public: the phone may have crashed before anyone signed in on it. Limited per
// address and per install, and each report is small, so a script can't fill
// the table. Staff read app_crash_reports with SQL. Chrome's page-quality
// reports arrive here too, as thread "chrome-quality" (ChromeQualityReports.java).
// docs/superpowers/specs/2026-12-04-android-order-alerts-design.md

import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { withFailureReport } from "@/lib/job-monitor";
import { AppCrashReportSchema } from "@/lib/android-app";
import { consumeRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { requestIp } from "@/lib/request-ip";
import { reportOrderError } from "@/lib/order-telemetry";

export const dynamic = "force-dynamic";

// A crashing app sends one report per start; a phone stuck in a crash loop
// still gets its first reports through.
const IP_LIMIT = 30;
const IP_WINDOW_SECONDS = 60 * 60;
const DEVICE_LIMIT = 10;
const DEVICE_WINDOW_SECONDS = 24 * 60 * 60;

/** Nobody signs in here, so with no limiter there is no writing: a flood would fill the table. */
function limiterDown(reason: string): NextResponse {
    reportOrderError(new Error(`Rate limiter unavailable: ${reason}`), { operation: "app-crash-rate-limit" });
    return NextResponse.json({ error: "Try again later" }, { status: 503 });
}

async function handlePOST(request: NextRequest): Promise<NextResponse> {
    const byIp = await consumeRateLimit(`app-crash-ip:${requestIp(request)}`, IP_LIMIT, IP_WINDOW_SECONDS);
    if (byIp.error) return limiterDown(byIp.error);
    if (!byIp.allowed) {
        return NextResponse.json({ error: "too_many" }, { status: 429, headers: rateLimitHeaders(byIp, IP_LIMIT) });
    }

    const body = AppCrashReportSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return NextResponse.json({ error: "Invalid body" }, { status: 400 });
    const report = body.data;

    const byDevice = await consumeRateLimit(`app-crash-device:${report.deviceId}`, DEVICE_LIMIT, DEVICE_WINDOW_SECONDS);
    if (byDevice.error) return limiterDown(byDevice.error);
    if (!byDevice.allowed) {
        return NextResponse.json({ error: "too_many" }, { status: 429, headers: rateLimitHeaders(byDevice, DEVICE_LIMIT) });
    }

    const { error } = await createSupabaseServiceClient().from("app_crash_reports").insert({
        device_id: report.deviceId,
        app_version: report.appVersion,
        android_sdk: report.sdk,
        device_label: report.label,
        thread: report.thread,
        stack: report.stack,
        happened_at: new Date(report.happenedAt).toISOString(),
    });
    if (error) throw new Error(`app_crash_reports insert failed: ${error.message}`);

    // One line in the logs, so a crash shows up without a query.
    console.error(`[android-app] crash v${report.appVersion} sdk${report.sdk} ${report.label ?? ""}: ${report.stack.split("\n", 1)[0]}`);
    return NextResponse.json({ ok: true });
}

export const POST = withFailureReport("api/app/crash POST", handlePOST);
