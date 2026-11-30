import { generateAuthenticationOptions } from "@simplewebauthn/server";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { withFailureReport } from "@/lib/job-monitor";
import { reportOrderError } from "@/lib/order-telemetry";
import { knownTransports, passkeyRelyingParty, savePasskeyChallenge } from "@/lib/passkey-server";
import { consumeRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { createSupabaseServerClient, createSupabaseServiceClient } from "@/lib/supabase-server";
import { isSupportViewer, refuseCrossSiteWrite } from "@/lib/auth/own-page-write";
import { readSignedInSession } from "@/lib/auth/step-up";

export const dynamic = "force-dynamic";

// Writes a row per call; the owner asks once or twice.
const USER_LIMIT = 20;
const WINDOW_SECONDS = 10 * 60;

const passkeyRows = z.array(z.object({ credential_id: z.string(), transports: z.array(z.string()) }));

/**
 * POST /api/auth/step-up/passkey/options: a challenge for the signed-in
 * user to sign with one of their own passkeys, to prove it is them before a
 * sensitive change (lib/auth/step-up.ts). Only their passkeys are offered.
 */
async function handlePOST(request: NextRequest): Promise<NextResponse> {
    const crossSite = refuseCrossSiteWrite(request);
    if (crossSite) return crossSite;
    const session = await readSignedInSession(await createSupabaseServerClient());
    if (!session) return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
    if (isSupportViewer(session.user)) return NextResponse.json({ success: false, error: "support_view" }, { status: 403 });

    const limit = await consumeRateLimit(`step-up-passkey:${session.user.id}`, USER_LIMIT, WINDOW_SECONDS);
    if (limit.error) reportOrderError(new Error(`Rate limiter unavailable: ${limit.error}`), { operation: "step-up-passkey-rate-limit" });
    if (!limit.allowed) {
        return NextResponse.json({ success: false, error: "too_many" }, { status: 429, headers: rateLimitHeaders(limit, USER_LIMIT) });
    }

    const service = createSupabaseServiceClient();
    const found = await service.from("user_passkeys").select("credential_id, transports").eq("user_id", session.user.id);
    if (found.error) throw new Error(`passkey list failed: ${found.error.message}`);
    const rows = passkeyRows.parse(found.data);
    if (rows.length === 0) return NextResponse.json({ success: false, error: "no_passkey" }, { status: 409 });

    const { rpID } = passkeyRelyingParty(request);
    const options = await generateAuthenticationOptions({
        rpID,
        userVerification: "required",
        allowCredentials: rows.map((row) => ({ id: row.credential_id, transports: knownTransports(row.transports) })),
    });
    const challengeId = await savePasskeyChallenge(service, options.challenge, "step_up", session.user.id);
    return NextResponse.json({ success: true, data: { challenge_id: challengeId, options } }, { headers: { "Cache-Control": "no-store" } });
}

export const POST = withFailureReport("api/auth/step-up/passkey/options POST", handlePOST);
