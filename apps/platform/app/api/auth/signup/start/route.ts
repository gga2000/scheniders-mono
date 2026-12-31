import { NextResponse, type NextRequest } from "next/server";
import { refuseCrossSiteWrite } from "@/lib/auth/own-page-write";
import { withFailureReport } from "@/lib/job-monitor";
import { reportOrderError } from "@/lib/order-telemetry";
import { consumeRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { requestIp } from "@/lib/request-ip";
import { saveSignupStart, signupStartSchema } from "@/lib/signup-start";
import { createSupabaseServiceClient } from "@/lib/supabase-server";

// Mobile carriers share addresses, so the cap is wide for people and still stops a script from filling the list.
const LIMIT = 60;
const WINDOW_SECONDS = 60 * 60;

/**
 * POST /api/auth/signup/start: the owner gave their WhatsApp number and goes
 * on (lib/signup-start.ts). The answer says nothing about the number, so it
 * cannot be used to ask who has a shop.
 */
async function handlePOST(request: NextRequest): Promise<NextResponse> {
    const refused = refuseCrossSiteWrite(request);
    if (refused) return refused;

    const parsed = signupStartSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ success: false, code: "invalid" }, { status: 400 });

    const limit = await consumeRateLimit(`signup-start:${requestIp(request)}`, LIMIT, WINDOW_SECONDS);
    if (limit.error) reportOrderError(new Error(`Rate limiter unavailable: ${limit.error}`), { operation: "signup-start-rate-limit" });
    if (!limit.allowed) {
        return NextResponse.json({ success: false, code: "too_many" }, { status: 429, headers: rateLimitHeaders(limit, LIMIT) });
    }

    const saved = await saveSignupStart(createSupabaseServiceClient(), parsed.data);
    return NextResponse.json({ success: saved }, { status: saved ? 200 : 500 });
}

export const POST = withFailureReport("api/auth/signup/start POST", handlePOST);
