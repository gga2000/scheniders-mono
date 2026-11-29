import { verifyAuthenticationResponse, type AuthenticationResponseJSON } from "@simplewebauthn/server";
import { isoBase64URL } from "@simplewebauthn/server/helpers";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { withFailureReport } from "@/lib/job-monitor";
import { knownTransports, passkeyRelyingParty, storedPasskey, takePasskeyChallenge } from "@/lib/passkey-server";
import { createSupabaseServerClient, createSupabaseServiceClient } from "@/lib/supabase-server";
import { isSupportViewer, refuseCrossSiteWrite } from "@/lib/auth/own-page-write";
import { issueStepUpProof, readSignedInSession, STEP_UP_PROOF_SECONDS } from "@/lib/auth/step-up";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
    challenge_id: z.string().uuid(),
    // Checked field by field by verifyAuthenticationResponse; here only its outline.
    response: z
        .object({ id: z.string().max(2048), rawId: z.string().max(2048), type: z.literal("public-key"), response: z.record(z.string(), z.unknown()) })
        .passthrough(),
});

function refused(): NextResponse {
    return NextResponse.json({ success: false, error: "not_verified" }, { status: 401 });
}

/**
 * POST /api/auth/step-up/passkey/verify: checks the signature against one of
 * the signed-in user's own passkeys, for the challenge this user was given.
 * Right, it answers a step-up token for this session (lib/auth/step-up.ts).
 */
async function handlePOST(request: NextRequest): Promise<NextResponse> {
    const crossSite = refuseCrossSiteWrite(request);
    if (crossSite) return crossSite;
    const session = await readSignedInSession(await createSupabaseServerClient());
    if (!session) return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
    if (isSupportViewer(session.user)) return NextResponse.json({ success: false, error: "support_view" }, { status: 403 });

    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ success: false, error: "bad_request" }, { status: 422 });

    const service = createSupabaseServiceClient();
    const challenge = await takePasskeyChallenge(service, parsed.data.challenge_id, "step_up");
    if (!challenge || challenge.user_id !== session.user.id) {
        return NextResponse.json({ success: false, error: "expired" }, { status: 400 });
    }

    // Someone else's passkey proves nothing about this account.
    const found = await service
        .from("user_passkeys")
        .select("id, user_id, credential_id, public_key, counter, transports")
        .eq("credential_id", parsed.data.response.id)
        .eq("user_id", session.user.id)
        .maybeSingle();
    if (found.error) throw new Error(`passkey lookup failed: ${found.error.message}`);
    if (!found.data) return refused();
    const passkey = storedPasskey.parse(found.data);

    const { rpID, origin } = passkeyRelyingParty(request);
    // The outline was checked above; the library validates every field it reads.
    const response = parsed.data.response as unknown as AuthenticationResponseJSON;
    const verification = await verifyAuthenticationResponse({
        response,
        expectedChallenge: challenge.challenge,
        expectedOrigin: origin,
        expectedRPID: rpID,
        requireUserVerification: true,
        credential: {
            id: passkey.credential_id,
            publicKey: isoBase64URL.toBuffer(passkey.public_key),
            counter: passkey.counter,
            transports: knownTransports(passkey.transports),
        },
    }).catch(() => null);
    if (!verification?.verified) return refused();

    const touched = await service
        .from("user_passkeys")
        .update({ counter: verification.authenticationInfo.newCounter, last_used_at: new Date().toISOString() })
        .eq("id", passkey.id);
    if (touched.error) throw new Error(`passkey counter update failed: ${touched.error.message}`);

    const token = await issueStepUpProof(service, session, "passkey");
    return NextResponse.json(
        { success: true, data: { step_up_token: token, expires_in: STEP_UP_PROOF_SECONDS } },
        { headers: { "Cache-Control": "no-store" } },
    );
}

export const POST = withFailureReport("api/auth/step-up/passkey/verify POST", handlePOST);
