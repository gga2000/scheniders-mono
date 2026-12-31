import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { readGoogleOwner } from "@/lib/auth/google-owner";
import { hasProfile } from "@/lib/auth/has-profile";
import { refuseCrossSiteWrite } from "@/lib/auth/own-page-write";
import { withFailureReport } from "@/lib/job-monitor";
import { reportOrderError } from "@/lib/order-telemetry";
import { hasShop, invalidSignup, shopMade, shopNotMade } from "@/lib/signup-answers";
import { admitSignup, refuseSignupFlood, shopFields } from "@/lib/signup-gate";
import { createShop, furnishShop, type ShopCreation } from "@/lib/signup-shop";
import { finishSignupStartLater } from "@/lib/signup-start";
import { agreedTerms } from "@/lib/signup-terms";
import { sendWelcomeLater } from "@/lib/signup-welcome";
import { createSupabaseServiceClient } from "@/lib/supabase-server";

const signupSchema = z.object(shopFields);

type ServiceClient = ReturnType<typeof createSupabaseServiceClient>;

/** False when it could not be saved, reported: a shop is not made for an owner whose agreement is not on record. */
async function saveAgreedTerms(db: ServiceClient, userId: string, version: string | undefined): Promise<boolean> {
    const agreed = agreedTerms(version);
    if (!agreed.terms) return true;
    const { error } = await db.auth.admin.updateUserById(userId, { app_metadata: agreed });
    if (error) reportOrderError(new Error(`Terms not saved: ${error.message}`), { operation: "signup-google-terms" });
    return !error;
}

/**
 * Someone who came in through the login page's Google button first was put on
 * the staff's list of people waiting for a shop (lib/team-provisioning.ts).
 * They have their own now. Reported when it fails: the shop stands.
 */
async function closeAccessRequest(db: ServiceClient, userId: string): Promise<void> {
    const now = new Date().toISOString();
    const { error } = await db
        .from("access_requests")
        .update({ status: "approved", reviewed_at: now, updated_at: now })
        .eq("user_id", userId)
        .eq("status", "pending");
    if (error) reportOrderError(new Error(`Access request not closed: ${error.message}`), { operation: "signup-access-request" });
}

/**
 * POST /api/auth/signup/google
 *
 * A new shop for the Google account this browser is signed in with. Google
 * has proven the email, so nothing is mailed and nothing waits; the same
 * checks as with an email and a password come first (lib/signup-gate.ts).
 * When no shop comes of it the account stays: it is its owner's way in, and
 * they can press the button again.
 */
async function handlePOST(request: NextRequest) {
    const refused = refuseCrossSiteWrite(request);
    if (refused) return refused;

    try {
        const flooded = await refuseSignupFlood(request);
        if (flooded) return flooded;

        const owner = await readGoogleOwner();
        if (!owner) return NextResponse.json({ error: "Continue with Google first.", code: "google_gone" }, { status: 401 });

        const parsed = signupSchema.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return invalidSignup(parsed.error);

        const db = createSupabaseServiceClient();
        if (await hasProfile(db, owner.userId)) return hasShop();

        const admitted = await admitSignup(request, db, parsed.data);
        if (admitted.refused) return admitted.refused;

        const agreed = await saveAgreedTerms(db, owner.userId, parsed.data.terms_version);
        const creation: ShopCreation = agreed
            ? await createShop(db, owner, admitted.details)
            : { ok: false, reason: "failed", message: "The agreement to the terms could not be saved" };
        if (!creation.ok) {
            await admitted.giveBackProof();
            return shopNotMade(creation);
        }
        const { shop } = creation;

        const setup = await furnishShop(db, owner, shop, { businessTypes: parsed.data.business_types, password: null });
        await closeAccessRequest(db, owner.userId);
        sendWelcomeLater(request, db, admitted, shop);
        finishSignupStartLater(db, parsed.data.start_id, shop.id);
        return shopMade(owner.userId, shop, setup, { signed_in: true });
    } catch (cause) {
        reportOrderError(cause, { operation: "signup-google" });
        return NextResponse.json({ error: "Internal server error" }, { status: 500 });
    }
}

export const POST = withFailureReport("api/auth/signup/google POST", handlePOST);
