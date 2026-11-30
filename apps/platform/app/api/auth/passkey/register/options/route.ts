import { generateRegistrationOptions } from "@simplewebauthn/server";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { withFailureReport } from "@/lib/job-monitor";
import { knownTransports, passkeyRelyingParty, savePasskeyChallenge } from "@/lib/passkey-server";
import { createSupabaseServerClient, createSupabaseServiceClient } from "@/lib/supabase-server";
import { isSupportViewer, refuseCrossSiteWrite } from "@/lib/auth/own-page-write";
import { readSignedInSession, signedInWithPasswordJustNow, STEP_UP_REQUIRED, stepUpProofHolds } from "@/lib/auth/step-up";

export const dynamic = "force-dynamic";

/** A person rarely needs more than their phone, laptop and a spare. */
const MAX_PASSKEYS = 10;

const existingRows = z.array(z.object({ credential_id: z.string(), transports: z.array(z.string()) }));

/** No body at all is the same as no proof (the passkey offer right after a password sign-in sends none). */
const bodySchema = z.object({ step_up_token: z.string().min(1).max(200).optional() }).nullable();

/**
 * POST /api/auth/passkey/register/options { step_up_token? }: what the
 * browser needs to create a passkey for the signed-in user. Signed-in only: a
 * passkey is added to an account its owner has already opened another way,
 * and only after proving it is them moments ago (lib/auth/step-up.ts), so a
 * stolen session cannot add a way back in. The proof is spent by verify.
 */
async function handlePOST(request: NextRequest): Promise<NextResponse> {
    const crossSite = refuseCrossSiteWrite(request);
    if (crossSite) return crossSite;
    const body = bodySchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return NextResponse.json({ success: false, error: "bad_request" }, { status: 422 });
    const session = await readSignedInSession(await createSupabaseServerClient());
    const user = session?.user;
    if (!session || !user?.email) return NextResponse.json({ success: false, error: "unauthorized" }, { status: 401 });
    if (isSupportViewer(user)) return NextResponse.json({ success: false, error: "support_view" }, { status: 403 });

    const service = createSupabaseServiceClient();
    const token = body.data?.step_up_token;
    const proven = signedInWithPasswordJustNow(session) || (token !== undefined && (await stepUpProofHolds(service, session, token)));
    if (!proven) return NextResponse.json({ success: false, error: STEP_UP_REQUIRED }, { status: 403 });

    const existing = await service.from("user_passkeys").select("credential_id, transports").eq("user_id", user.id);
    if (existing.error) throw new Error(`passkey list failed: ${existing.error.message}`);
    const rows = existingRows.parse(existing.data);
    if (rows.length >= MAX_PASSKEYS) return NextResponse.json({ success: false, error: "too_many_passkeys" }, { status: 409 });

    const { rpID, rpName } = passkeyRelyingParty(request);
    const options = await generateRegistrationOptions({
        rpName,
        rpID,
        userName: user.email,
        userID: new TextEncoder().encode(user.id),
        attestationType: "none",
        // The device already holding a passkey for this account refuses to make a second.
        excludeCredentials: rows.map((row) => ({ id: row.credential_id, transports: knownTransports(row.transports) })),
        // Discoverable + verified: sign-in needs no email, and always a fingerprint, face or PIN.
        authenticatorSelection: { residentKey: "required", userVerification: "required" },
    });
    const challengeId = await savePasskeyChallenge(service, options.challenge, "register", user.id);
    return NextResponse.json({ success: true, data: { challenge_id: challengeId, options } }, { headers: { "Cache-Control": "no-store" } });
}

export const POST = withFailureReport("api/auth/passkey/register/options POST", handlePOST);
