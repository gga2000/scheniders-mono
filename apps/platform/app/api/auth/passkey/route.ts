import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { withFailureReport } from "@/lib/job-monitor";
import { createSupabaseServerClient, createSupabaseServiceClient } from "@/lib/supabase-server";
import { refuseCrossSiteWrite } from "@/lib/auth/own-page-write";
import { readSignedInSession, spendFreshProof, STEP_UP_REQUIRED, withSpentProof } from "@/lib/auth/step-up";

/** The step-up proof, sent as a header so the DELETE needs no body. */
const STEP_UP_HEADER = "x-step-up-token";

export const dynamic = "force-dynamic";

const listRows = z.array(
    z.object({ id: z.string().uuid(), label: z.string(), created_at: z.string(), last_used_at: z.string().nullable() }),
);

async function signedInUserId(): Promise<string | null> {
    const session = await createSupabaseServerClient();
    const { data } = await session.auth.getUser();
    return data.user?.id ?? null;
}

/** GET /api/auth/passkey: the signed-in user's own passkeys, for Settings. Never the keys themselves. */
async function handleGET(): Promise<NextResponse> {
    const userId = await signedInUserId();
    if (!userId) return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
    const { data, error } = await createSupabaseServiceClient()
        .from("user_passkeys")
        .select("id, label, created_at, last_used_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: true });
    if (error) throw new Error(`passkey list failed: ${error.message}`);
    return NextResponse.json({ success: true, data: listRows.parse(data) }, { headers: { "Cache-Control": "no-store" } });
}

/**
 * DELETE /api/auth/passkey?id=…: removes one of the signed-in user's own
 * passkeys. A stolen session must not strip the owner's other ways in, so
 * this needs a fresh proof (a password sign-in moments ago, or the step-up
 * token in x-step-up-token), like adding one does (R4-AUTH-04). Answers
 * step_up_required (403) until it comes.
 */
async function handleDELETE(request: NextRequest): Promise<NextResponse> {
    const crossSite = refuseCrossSiteWrite(request);
    if (crossSite) return crossSite;
    const session = await readSignedInSession(await createSupabaseServerClient());
    if (!session) return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
    const id = z.string().uuid().safeParse(new URL(request.url).searchParams.get("id"));
    if (!id.success) return NextResponse.json({ success: false, error: "bad_request" }, { status: 422 });
    const service = createSupabaseServiceClient();
    const token = z.string().min(1).max(200).safeParse(request.headers.get(STEP_UP_HEADER) ?? undefined);
    const proof = await spendFreshProof(service, session, token.success ? token.data : undefined);
    if (!proof) return NextResponse.json({ success: false, error: STEP_UP_REQUIRED }, { status: 403 });
    return withSpentProof(service, proof, async () => {
        // Scoped to the caller: someone else's id matches no row.
        const { error } = await service.from("user_passkeys").delete().eq("id", id.data).eq("user_id", session.user.id);
        if (error) throw new Error(`passkey delete failed: ${error.message}`);
        return NextResponse.json({ success: true });
    });
}

export const GET = withFailureReport("api/auth/passkey GET", handleGET);
export const DELETE = withFailureReport("api/auth/passkey DELETE", handleDELETE);
