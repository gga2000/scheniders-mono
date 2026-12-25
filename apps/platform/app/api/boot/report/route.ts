import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { withFailureReport } from "@/lib/job-monitor";
import { readBootReport } from "@/lib/boot/report-read";
import { parseStoredPeriod } from "@/lib/finance/period";

export const dynamic = "force-dynamic";

/** Per-user answers: never kept by a browser or a shared cache. */
const PRIVATE = { "Cache-Control": "private, no-store" };

/**
 * GET /api/boot/report — the orders the Reports page opens on
 * (lib/boot/report.ts). `?period=` is the period the browser keeps, raw. 401 when signed out, 204 when there are none to send,
 * 500 (reported) when a read fails; the page then reads them itself.
 */
async function handleGET(request: NextRequest) {
    const client = await createSupabaseServerClient();
    const { data, error } = await client.auth.getClaims();
    const userId = data?.claims?.sub;
    if (error || !userId) return NextResponse.json({ error: "Not signed in" }, { status: 401, headers: PRIVATE });

    const report = await readBootReport(client, userId, parseStoredPeriod(request.nextUrl.searchParams.get("period")), Date.now());
    if (!report) return new NextResponse(null, { status: 204, headers: PRIVATE });
    return NextResponse.json(report, { headers: PRIVATE });
}

export const GET = withFailureReport("api/boot/report GET", handleGET);
