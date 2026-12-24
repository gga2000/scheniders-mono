import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { requireRequestCaller } from "@/lib/auth/require-request-caller";
import { loadPrimeContacts, primeContactsSchema, savePrimeContacts } from "@/lib/prime/contacts";
import { withFailureReport } from "@/lib/job-monitor";

export const dynamic = "force-dynamic";

/**
 * GET /api/prime/contacts — the numbers the store keeps for Prime and its
 * wording of the pickup message. Any member may read them, since whoever
 * packs the parcels calls the driver.
 */
async function handleGET(request: NextRequest) {
    const caller = await requireRequestCaller(request, "member");
    if (!caller.ok) return caller.response;
    return NextResponse.json({ success: true, ...(await loadPrimeContacts(createSupabaseServiceClient(), caller.tenantId)) });
}

/** PUT /api/prime/contacts — replaces them, for the caller's own store. Administrators only. */
async function handlePUT(request: NextRequest) {
    const caller = await requireRequestCaller(request, "tenant-admin");
    if (!caller.ok) return caller.response;
    const parsed = primeContactsSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ success: false, error: "Invalid contacts" }, { status: 400 });
    await savePrimeContacts(createSupabaseServiceClient(), caller.tenantId, parsed.data, caller.userId);
    return NextResponse.json({ success: true, ...parsed.data });
}

export const GET = withFailureReport("api/prime/contacts GET", handleGET);
export const PUT = withFailureReport("api/prime/contacts PUT", handlePUT);
