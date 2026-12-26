import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isSupportViewer, refuseCrossSiteWrite } from "@/lib/auth/own-page-write";
import { readSignedInSession, spendFreshProof, STEP_UP_REQUIRED, withSpentProof } from "@/lib/auth/step-up";
import { changeUnprovenEmail, mailConfirmLinkAgain } from "@/lib/auth/unproven-email";
import { isEmailUnproven } from "@/lib/email-unproven";
import { confirmMailReturn } from "@/lib/first-page";
import { withFailureReport } from "@/lib/job-monitor";
import { reportOrderError } from "@/lib/order-telemetry";
import { consumeRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { requestIp } from "@/lib/request-ip";
import { emailInUse } from "@/lib/signup-fix";
import { createSupabaseServerClient, createSupabaseServiceClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

// Each one is a mail from Supabase's shared budget, to an address nobody has
// proven yet: the caps stop a page from mailing strangers in a loop.
const IP_LIMIT = 30;
const ACCOUNT_LIMIT = 8;
const WINDOW_SECONDS = 60 * 60;

const bodySchema = z.object({
    /** The right address, when the one signed up with has a typo. */
    email: z.string().trim().toLowerCase().pipe(z.email()).optional(),
    /** From /api/auth/step-up, when this session had to prove itself first. */
    step_up_token: z.string().min(1).max(200).optional(),
});

const NO_STORE = { "Cache-Control": "no-store" };

const refuse = (status: number, code: string, extra: Record<string, unknown> = {}) =>
    NextResponse.json({ success: false, code, ...extra }, { status, headers: NO_STORE });

/** The hourly caps; null while there is room for one more mail. */
async function refuseFlood(request: NextRequest, userId: string): Promise<NextResponse | null> {
    for (const [key, max] of [[`confirm-mail:ip:${requestIp(request)}`, IP_LIMIT], [`confirm-mail:user:${userId}`, ACCOUNT_LIMIT]] as const) {
        const limit = await consumeRateLimit(key, max, WINDOW_SECONDS);
        if (limit.error) reportOrderError(new Error(`Rate limiter unavailable: ${limit.error}`), { operation: "confirm-mail-rate-limit" });
        if (!limit.allowed) {
            return NextResponse.json({ success: false, code: "too_many" }, { status: 429, headers: { ...NO_STORE, ...rateLimitHeaders(limit, max) } });
        }
    }
    return null;
}

/**
 * POST /api/auth/confirm-mail { email?, step_up_token? }: a new owner, already
 * in the shop, asks for the link that confirms their email
 * (lib/auth/unproven-email.ts).
 *
 * Without `email` the link goes to the account's own address again. With one,
 * the account moves there first: a mistyped address could never be confirmed
 * otherwise. Whoever reads that mailbox can reset the password, so moving it
 * needs a fresh proof that this is the owner, like every change to how the
 * account signs in; step_up_required (403) until it comes. Once the email is
 * confirmed, nothing here changes it.
 */
async function handlePOST(request: NextRequest): Promise<NextResponse> {
    const crossSite = refuseCrossSiteWrite(request);
    if (crossSite) return crossSite;
    const session = await readSignedInSession(await createSupabaseServerClient());
    if (!session) return refuse(401, "unauthorized");
    const { user } = session;
    if (isSupportViewer(user)) return refuse(403, "support_view");
    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return refuse(422, "invalid");
    if (!user.email || !isEmailUnproven(user)) return refuse(409, "confirmed");

    const db = createSupabaseServiceClient();
    const from = user.email.toLowerCase();
    const to = parsed.data.email ?? from;
    const redirectTo = confirmMailReturn(request.nextUrl.origin);

    if (to === from) {
        const flood = await refuseFlood(request, user.id);
        if (flood) return flood;
        const mail = await mailConfirmLinkAgain(db, { userId: user.id, email: from }, redirectTo);
        if (mail.sent) return NextResponse.json({ success: true, data: { email: from } }, { headers: NO_STORE });
        if ("proven" in mail) return refuse(409, "confirmed");
        if ("waitSeconds" in mail) return refuse(429, "wait", { retry_after: mail.waitSeconds });
        reportOrderError(mail.error, { operation: "confirm-mail" });
        return refuse(502, "send_failed");
    }

    const proof = await spendFreshProof(db, session, parsed.data.step_up_token);
    if (!proof) return refuse(403, STEP_UP_REQUIRED);
    return withSpentProof(db, proof, async () => {
        const flood = await refuseFlood(request, user.id);
        if (flood) return flood;
        if (await emailInUse(db, to, user.id)) return refuse(409, "email_taken");
        const change = await changeUnprovenEmail(db, { userId: user.id, from, to }, redirectTo);
        if (change.ok) return NextResponse.json({ success: true, data: { email: to } }, { headers: NO_STORE });
        if ("confirmed" in change) return refuse(409, "confirmed");
        if ("waitSeconds" in change) return refuse(429, "wait", { retry_after: change.waitSeconds });
        reportOrderError(change.error, { operation: "confirm-mail-fix" });
        return refuse(502, "send_failed");
    });
}

export const POST = withFailureReport("api/auth/confirm-mail POST", handlePOST);
