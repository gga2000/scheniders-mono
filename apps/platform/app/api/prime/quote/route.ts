import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { requireRequestCaller } from "@/lib/auth/require-request-caller";
import { isPrimeUnreachable, PrimeApiError } from "@/lib/prime/client";
import { loadPrimeLink } from "@/lib/prime/connection";
import { primeStateOf } from "@/lib/prime/district";
import { primeFeeQuote } from "@/lib/prime/desk-preview";
import { consumeRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { withFailureReport } from "@/lib/job-monitor";

export const dynamic = "force-dynamic";

/** Price checks one store may make in a minute: a few people typing orders at once. */
const QUOTE_LIMIT = 60;

const bodySchema = z.object({
    city: z.string().trim().max(100).default(""),
    governorate: z.string().trim().max(10).default(""),
    districtId: z.number().int().positive().max(999_999_999).optional(),
    /** What Prime collects (IQD); 0 for a prepaid parcel. */
    amount: z.number().int().min(0).max(5_000_000),
});

/**
 * POST /api/prime/quote — Prime's fee for a parcel of this amount to this
 * governorate (and district), for the new-order form's live fee. Read only;
 * cached with the dispatch desk's look-ups. Any member.
 */
async function handlePOST(request: NextRequest) {
    const caller = await requireRequestCaller(request, "member");
    if (!caller.ok) return caller.response;

    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ success: false, error: parsed.error.issues[0]?.message ?? "Invalid input" }, { status: 400 });

    // Every new amount is a live call on the one Prime login all stores share.
    const limit = await consumeRateLimit(`prime-quote:${caller.tenantId}`, QUOTE_LIMIT, 60);
    if (!limit.allowed) {
        return NextResponse.json({ success: false, error: "Too many price checks. Wait a minute." }, { status: 429, headers: rateLimitHeaders(limit, QUOTE_LIMIT) });
    }

    const link = await loadPrimeLink(createSupabaseServiceClient(), caller.tenantId);
    if (!link) return NextResponse.json({ success: true, connected: false });
    const { client, connection: merchant } = link;

    const { city, governorate, districtId, amount } = parsed.data;
    const state = primeStateOf({ city, governorate_code: governorate, validated_governorate_code: undefined, address_details: undefined });
    if (!state) return NextResponse.json({ success: true, connected: true, state: null, fee: null });

    try {
        const fee = await primeFeeQuote(client, merchant.merchantLoginId, state, amount, districtId);
        return NextResponse.json({ success: true, connected: true, state, fee });
    } catch (err) {
        if (isPrimeUnreachable(err) || err instanceof PrimeApiError) {
            return NextResponse.json({ success: false, reason: "prime_unreachable" }, { status: 502 });
        }
        throw err;
    }
}

export const POST = withFailureReport("api/prime/quote POST", handlePOST);
