import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClientWithToken } from "@/lib/supabase-server";
import { isOAuthClientToken } from "@scheniders/shared";
import { withFailureReport } from "@/lib/job-monitor";
import { isSideReadName, SIDE_READS, type SideReadName } from "@/lib/side-reads";

export const dynamic = "force-dynamic";

/** Per-user answers: never kept by a browser or a shared cache. */
const PRIVATE = { "Cache-Control": "private, no-store" };

type Answer = { ok: true; data: unknown } | { ok: false; error: string };

const messageOf = (error: unknown): string =>
    typeof error === "object" && error !== null && "message" in error && typeof error.message === "string" ? error.message : "failed";

/**
 * GET /api/reads?names=a,b — several of the small reads around a page in one
 * answer (lib/side-reads.ts). Each runs with the caller's own token, so row
 * security decides what it returns; the shop is the one their profile has
 * open, never one the request names. A read that fails is marked in the
 * answer and leaves the others alone.
 */
async function handleGET(request: NextRequest) {
    const names = [...new Set((request.nextUrl.searchParams.get("names") ?? "").split(","))];
    if (!names.every(isSideReadName)) return NextResponse.json({ error: "Bad request" }, { status: 400, headers: PRIVATE });

    const refused = () => NextResponse.json({ error: "Not signed in" }, { status: 401, headers: PRIVATE });
    const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    if (!token || isOAuthClientToken(token)) return refused();
    const client = createSupabaseServerClientWithToken(token);
    const { data: verified, error: claimsError } = await client.auth.getClaims(token);
    if (claimsError || !verified?.claims.sub) return refused();

    const { data: profile, error } = await client
        .from("user_profiles")
        .select("current_tenant_id")
        .eq("id", verified.claims.sub)
        .maybeSingle();
    if (error) throw new Error(`Profile read failed: ${error.message}`);
    const tenantId: unknown = profile?.current_tenant_id;
    if (typeof tenantId !== "string") return NextResponse.json({ error: "No active store" }, { status: 409, headers: PRIVATE });

    const read = async (name: SideReadName): Promise<[SideReadName, Answer]> => {
        try {
            return [name, { ok: true, data: await SIDE_READS[name](client, tenantId) }];
        } catch (failure) {
            return [name, { ok: false, error: messageOf(failure) }];
        }
    };
    const answers = Object.fromEntries(await Promise.all(names.map(read)));
    return NextResponse.json({ tenantId, answers }, { headers: PRIVATE });
}

export const GET = withFailureReport("api/reads GET", handleGET);
