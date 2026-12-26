import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { normalizeIraqiMobile } from "@scheniders/shared";
import { isEmailUnproven } from "@/lib/email-unproven";
import { confirmMailReturn } from "@/lib/first-page";
import { withFailureReport } from "@/lib/job-monitor";
import { reportOrderError } from "@/lib/order-telemetry";
import { consumeRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { requestIp } from "@/lib/request-ip";
import { changeSignupEmail, emailInUse, storeConfigsWithPhone } from "@/lib/signup-fix";
import { linkSignupProof, loadSignupWhatsApp, releaseSignupProof, spendSignupProof } from "@/lib/signup-phone-code";
import { signupWaitOpen, signupWaitTicketMatches } from "@/lib/signup-wait";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { verifyTurnstile } from "@/lib/turnstile";

export const dynamic = "force-dynamic";

// Each fix of the email mails a confirm link. A merchant fixes a typo once or
// twice; the per-account cap stops a page from mailing strangers in a loop.
const IP_LIMIT = 30;
const ACCOUNT_LIMIT = 8;
const WINDOW_SECONDS = 60 * 60;

const bodySchema = z
    .object({
        user_id: z.uuid(),
        ticket: z.string().min(16).max(128),
        email: z.string().trim().toLowerCase().pipe(z.email()).optional(),
        // A fixed number must be an Iraqi mobile; it is saved as 07XXXXXXXXX.
        contact_phone: z
            .string()
            .max(40)
            .optional()
            .transform((v, ctx) => {
                if (v === undefined) return undefined;
                const mobile = normalizeIraqiMobile(v);
                if (!mobile) {
                    ctx.addIssue({ code: "custom", message: "Not an Iraqi mobile number" });
                    return z.NEVER;
                }
                return mobile;
            }),
        phone_proof: z.uuid().optional(),
        captcha_token: z.string().optional(),
    })
    .refine((body) => body.email !== undefined || body.contact_phone !== undefined, { message: "Nothing to fix" });

const refuse = (status: number, code: string, extra: Record<string, unknown> = {}) =>
    NextResponse.json({ success: false, code, ...extra }, { status, headers: { "Cache-Control": "no-store" } });

/**
 * POST /api/auth/signup/fix { user_id, ticket, email?, contact_phone?, phone_proof?, captcha_token? }
 *
 * The sign-up page fixes the email or the phone its owner mistyped, while
 * the new account is still unconfirmed (lib/signup-fix.ts). Only the page
 * holding the account's ticket may (lib/signup-wait.ts). A new email gets a
 * new confirm link, which retires the one mailed to the mistyped address.
 */
async function handlePOST(request: NextRequest): Promise<NextResponse> {
    const ip = requestIp(request);
    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
        const issue = parsed.error.issues[0];
        const field = typeof issue?.path[0] === "string" ? issue.path[0] : null;
        return refuse(400, "invalid", { field });
    }
    const { user_id: userId, ticket, email, contact_phone: phone, phone_proof: phoneProof, captcha_token: captchaToken } = parsed.data;

    for (const [key, max] of [[`signup-fix:ip:${ip}`, IP_LIMIT], [`signup-fix:user:${userId}`, ACCOUNT_LIMIT]] as const) {
        const limit = await consumeRateLimit(key, max, WINDOW_SECONDS);
        if (limit.error) reportOrderError(new Error(`Rate limiter unavailable: ${limit.error}`), { operation: "signup-fix-rate-limit" });
        if (!limit.allowed) {
            return NextResponse.json({ success: false, code: "too_many" }, { status: 429, headers: rateLimitHeaders(limit, max) });
        }
    }

    // Like sign-up itself: this route writes with the service role, which Supabase's own CAPTCHA never sees.
    const captcha = await verifyTurnstile(captchaToken, ip === "unknown" ? null : ip);
    if (!captcha.ok) {
        if (captcha.reason === "unavailable") {
            reportOrderError(new Error("Turnstile siteverify unavailable"), { operation: "signup-fix-captcha" });
            return refuse(503, "captcha_unavailable");
        }
        return refuse(403, "captcha_failed");
    }

    const db = createSupabaseServiceClient();
    const { data: found, error: userError } = await db.auth.admin.getUserById(userId);
    if (userError || !found.user) return refuse(404, "unknown");
    const user = found.user;
    if (!signupWaitTicketMatches(ticket, user.app_metadata?.signup_wait)) return refuse(404, "unknown");
    if (!signupWaitOpen(user.created_at)) return refuse(410, "expired");
    // An account its owner can already enter is theirs to change signed in. The
    // mark says so too, in the moment a mail goes out and the auth server holds
    // the account unconfirmed (lib/auth/unproven-email.ts).
    if (user.email_confirmed_at || isEmailUnproven(user)) return refuse(409, "confirmed");

    // The store sign-up made with this account: the owner cannot have switched stores before signing in once.
    const { data: profile, error: profileError } = await db
        .from("user_profiles")
        .select("current_tenant_id")
        .eq("id", userId)
        .maybeSingle();
    if (profileError) throw new Error(`Signup fix: profile read failed: ${profileError.message}`);
    const tenantId: unknown = profile?.current_tenant_id;
    if (typeof tenantId !== "string") return refuse(404, "unknown");

    const fixed: { email: string | null; contact_phone: string | null } = { email: user.email ?? null, contact_phone: null };

    // ── The email first: when it cannot be fixed, nothing is ──
    const currentEmail = (user.email ?? "").toLowerCase();
    if (email !== undefined && email !== currentEmail) {
        if (await emailInUse(db, email, userId)) return refuse(409, "email_taken");
        const change = await changeSignupEmail(
            db,
            { userId, from: currentEmail, to: email },
            confirmMailReturn(request.nextUrl.origin),
        );
        if (!change.ok) {
            if ("confirmed" in change) return refuse(409, "confirmed");
            if ("waitSeconds" in change) return refuse(429, "wait", { retry_after: change.waitSeconds });
            reportOrderError(change.error, { operation: "signup-fix-email", tenantId });
            return refuse(502, "send_failed");
        }
        fixed.email = email;
    }

    // ── The phone: the owner's mobile and the store's WhatsApp ──
    const { data: store, error: storeError } = await db
        .from("tenants")
        .select("contact_phone, store_config, store_config_v2")
        .eq("id", tenantId)
        .single();
    if (storeError) throw new Error(`Signup fix: store read failed: ${storeError.message}`);
    fixed.contact_phone = typeof store.contact_phone === "string" ? store.contact_phone : null;

    if (phone !== undefined && phone !== fixed.contact_phone) {
        // While the console's switch is on, a number is kept only once its owner proved it (B11).
        const signupWhatsApp = await loadSignupWhatsApp(db);
        const proven = signupWhatsApp.phone_code;
        if (proven && (!phoneProof || !(await spendSignupProof(db, phoneProof, phone)))) {
            return refuse(422, "phone_unverified", { email: fixed.email });
        }
        const { error: phoneError } = await db
            .from("tenants")
            .update({
                contact_phone: phone,
                contact_phone_verified_at: proven ? new Date().toISOString() : null,
                ...storeConfigsWithPhone(store.store_config, store.store_config_v2, phone),
            })
            .eq("id", tenantId);
        if (phoneError) {
            if (proven && phoneProof) await releaseSignupProof(db, phoneProof);
            throw new Error(`Signup fix: phone not saved: ${phoneError.message}`);
        }
        if (proven && phoneProof) await linkSignupProof(db, phoneProof, tenantId);
        fixed.contact_phone = phone;
    }

    return NextResponse.json({ success: true, data: fixed }, { headers: { "Cache-Control": "no-store" } });
}

export const POST = withFailureReport("api/auth/signup/fix POST", handlePOST);
