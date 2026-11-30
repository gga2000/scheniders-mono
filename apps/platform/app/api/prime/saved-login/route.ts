import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { requireRequestCaller, type RequestCaller } from "@/lib/auth/require-request-caller";
import { consumeRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { withFailureReport } from "@/lib/job-monitor";
import { reportOrderError } from "@/lib/order-telemetry";
import { openPrimePassword, primeLoginKeyFromEnv } from "@/lib/prime/login-seal";
import { primeMerchantKey } from "@scheniders/shared/prime-merchant-key";
import { bearerStepUpSession, spendFreshProof, STEP_UP_REQUIRED, withSpentProof } from "@/lib/auth/step-up";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
/** Times a store may open its saved password in a minute. */
const REVEAL_LIMIT = 10;
const REVEAL_WINDOW_SECONDS = 60;

type ServiceDb = ReturnType<typeof createSupabaseServiceClient>;
type Caller = Extract<RequestCaller, { ok: true }>;

const askedSchema = z.object({ requested_by: z.string().nullable(), new_login_id: z.string().nullable() }).nullable();

/**
 * The step-up token from /api/auth/step-up rides in a header, never in the
 * URL, where logs and Sentry breadcrumbs would keep it.
 */
const STEP_UP_HEADER = "x-step-up-token";
const stepUpTokenSchema = z.string().min(1).max(200);
const ownerSchema = z.array(z.object({ user_id: z.string() }));

/**
 * Who may open the password (C-04): the store's own admin (not our staff
 * acting as one, not a look-only support view) who is either the person who
 * asked for the account with this login (the store's latest new-account
 * request), or the shop's owner (its first active admin, support_shop_owner).
 * Another admin of the store sees the login only.
 */
async function mayReveal(db: ServiceDb, caller: Caller, loginId: string): Promise<boolean> {
    if (caller.role !== "admin" || caller.readOnly || caller.platformAdmin) return false;
    const { data: asked, error } = await db
        .from("prime_link_requests")
        .select("requested_by, new_login_id")
        .eq("tenant_id", caller.tenantId)
        .eq("kind", "new")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
    if (error) throw new Error(`prime_link_requests read failed: ${error.message}`);
    const request = askedSchema.parse(asked ?? null);
    if (request?.requested_by === caller.userId && request.new_login_id !== null && primeMerchantKey(request.new_login_id) === primeMerchantKey(loginId)) {
        return true;
    }
    const { data: owner, error: ownerError } = await db.rpc("support_shop_owner", { p_tenant_id: caller.tenantId });
    if (ownerError) throw new Error(`support_shop_owner failed: ${ownerError.message}`);
    return ownerSchema.parse(owner ?? [])[0]?.user_id === caller.userId;
}

/**
 * GET /api/prime/saved-login — the Prime app sign-in the store picked when it
 * asked us for a new Prime account, so the owner can look it up when they
 * forget it. Answers `{ saved: null }` for a store that has none.
 *
 * The login is shown to the store's admins, with `canReveal` for the page.
 * `?reveal=1` also opens the password, only for whoever mayReveal allows,
 * only while the limiter can count (it refuses when it cannot), and only
 * after this session proved it is the owner moments ago (security review
 * round 3, S-02): a password sign-in in the last 10 minutes, or a step-up
 * proof (X-Step-Up-Token), spent here, as for a new password
 * (lib/auth/step-up.ts). A stolen session must not walk off with the
 * courier account's password. Without one it answers step_up_required and
 * the page shows "Confirm it's you".
 */
async function handleGET(request: NextRequest) {
    const caller = await requireRequestCaller(request, "tenant-admin");
    if (!caller.ok) return caller.response;

    const db = createSupabaseServiceClient();
    const { data, error } = await db
        .from("prime_saved_logins")
        .select("login_id, password_sealed")
        .eq("tenant_id", caller.tenantId)
        .maybeSingle();
    if (error) throw new Error(`prime_saved_logins read failed: ${error.message}`);
    if (!data) return NextResponse.json({ success: true, saved: null }, { headers: NO_STORE });

    const allowed = await mayReveal(db, caller, data.login_id);
    const reveal = request.nextUrl.searchParams.get("reveal") === "1";
    if (!reveal) {
        return NextResponse.json({ success: true, saved: { loginId: data.login_id }, canReveal: allowed }, { headers: NO_STORE });
    }

    if (!allowed) {
        return NextResponse.json(
            { success: false, error: "Only the store's owner, or whoever asked for the account, can see the password." },
            { status: 403, headers: NO_STORE },
        );
    }
    const limit = await consumeRateLimit(`prime-saved-login:${caller.tenantId}`, REVEAL_LIMIT, REVEAL_WINDOW_SECONDS);
    if (limit.error) {
        reportOrderError(new Error(`Rate limiter unavailable: ${limit.error}`), { operation: "prime-saved-login-rate-limit", tenantId: caller.tenantId });
        return NextResponse.json(
            { success: false, error: "ما كدرنا نظهر الرمز هسه. جرّب مرة ثانية بعد شوية." },
            { status: 503, headers: NO_STORE },
        );
    }
    if (!limit.allowed) {
        return NextResponse.json(
            { success: false, error: "حاولت هواية مرات. انتظر دقيقة وجرّب مرة ثانية." },
            { status: 429, headers: { ...rateLimitHeaders(limit, REVEAL_LIMIT), ...NO_STORE } },
        );
    }
    const key = primeLoginKeyFromEnv();
    if (!key) throw new Error("PRIME_LOGIN_KEY is not set: cannot open the saved Prime password");

    const session = bearerStepUpSession(request, caller.userId);
    const stepUpToken = stepUpTokenSchema.safeParse(request.headers.get(STEP_UP_HEADER) ?? undefined);
    const proof = session ? await spendFreshProof(db, session, stepUpToken.success ? stepUpToken.data : undefined) : null;
    if (!proof) return NextResponse.json({ success: false, error: STEP_UP_REQUIRED }, { status: 403, headers: NO_STORE });

    return withSpentProof(db, proof, async () => {
        const password = openPrimePassword(data.password_sealed, caller.tenantId, key);
        return NextResponse.json({ success: true, saved: { loginId: data.login_id, password } }, { headers: NO_STORE });
    });
}

export const GET = withFailureReport("api/prime/saved-login GET", handleGET);
