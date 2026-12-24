import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { requireRequestCaller } from "@/lib/auth/require-request-caller";
import { consumeRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { getPrimeClient } from "@/lib/prime/server-client";
import { loadPrimeLink } from "@/lib/prime/connection";
import { normalizeIraqiPhone } from "@/lib/order-utils";
import { withFailureReport } from "@/lib/job-monitor";
import { reportOrderError } from "@/lib/order-telemetry";
import { checkPrimeLinkRequest, linkPrimeRequest, primeAccountProven, type PrimeLinkRequestRow, type PrimeShopChoice } from "@/lib/prime/self-link";
import {
    alertPrimeLinkCodes,
    checkPrimeLinkCode,
    markPrimeLinkCodeLocked,
    primeLinkCodeLocked,
    primePhoneDigest,
    primeLinkCodeState,
    sendPrimeLinkCode,
    type PrimeCodeRequest,
} from "@/lib/prime/link-code";
import { PRIME_LINK_OUTCOMES, type PrimeLinkOutcome } from "@/lib/prime/link-outcomes";
import { primeLoginKeyFromEnv, sealPrimePassword } from "@/lib/prime/login-seal";
import { SIGNUP_CODE_PATTERN } from "@/lib/signup-phone-code";
import { IRAQ_GOVERNORATES, maskIraqiMobileLastTwo } from "@scheniders/shared";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const IRAQI_MOBILE = /^07\d{9}$/;
/** Checks a store may start: each one is two Prime calls. */
const CHECK_LIMIT = 6;
const CHECK_WINDOW_SECONDS = 60;

/**
 * Each code is a paid WhatsApp message from Fermi's own number to a phone the
 * store does not show it owns. Sends count per (phone, asking store), so
 * other stores cannot use up a store's codes (TI-R3-03), under one ceiling
 * for the phone so its owner is not spammed:
 * - 5 an hour per store, whatever the phone (a store's own pace);
 * - 3 a day per store to one phone: its own room, the same as before;
 * - 9 a day to one phone from all stores: three stores' full room (it was 6).
 *   Two other stores spending all of theirs leave the owner all 3 of its own;
 *   using the owner's up takes three, each a store with its own signed-in
 *   admin, and the cap alerts staff with the stores named. Nine is also the
 *   most messages a phone gets from us in a day.
 * There is no hourly cap shared by stores: one store's three codes would
 * hold the owner off for that hour. The resend wait (one a minute per
 * request) and the per-store limits pace each store. Wrong tries are counted
 * per store the same way in the database (prime_link_code_locked_for).
 * These limits refuse when the limiter cannot count (a code check is a guess
 * at a secret; a send costs money and reaches someone else's phone).
 */
const CODE_SEND_TENANT_LIMIT = 5;
const CODE_SEND_WINDOW_SECONDS = 60 * 60;
const CODE_SEND_STORE_PHONE_DAY_LIMIT = 3;
const CODE_SEND_PHONE_DAY_LIMIT = 9;
const CODE_SEND_DAY_SECONDS = 24 * 60 * 60;
/** Five wrong tries lock each code; this bounds a store across resent codes. */
const CODE_CHECK_LIMIT = 10;
const CODE_CHECK_WINDOW_SECONDS = 10 * 60;

/** A Prime login: letters, digits and . _ - @, or a phone number. */
const PRIME_LOGIN = /^[A-Za-z0-9._@-]{3,40}$/;
const PRIME_STATES = new Set<string>(IRAQ_GOVERNORATES.map((g) => g.oms_code));

const newAccountSchema = z.object({
    name: z.string().trim().min(1).max(100),
    phone: z.string().min(1).max(32),
    state: z.string().refine((code) => PRIME_STATES.has(code)),
    loginId: z.string().trim().regex(PRIME_LOGIN),
    password: z.string().min(6).max(64),
    shopName: z.string().trim().min(1).max(100).optional(),
});

const bodySchema = z.union([
    z.object({ newAccount: newAccountSchema }),
    z.object({ phone: z.string().min(1).max(32) }),
    z.object({ shopId: z.number().int().positive() }),
    z.object({ recheck: z.literal(true) }),
    z.object({ sendCode: z.literal(true) }),
    z.object({ code: z.string().max(12) }),
]);

const shopsSchema = z.array(z.object({ id: z.number().int().positive(), name: z.string() }));

type ServiceDb = ReturnType<typeof createSupabaseServiceClient>;

/** A changed request starts with no code proof and no staff reason. */
const NO_PROOF = { code_phone: null, code_verified_login: null, code_verified_at: null, approval_reason: null };

/** The store's open request as the database keeps it; an outcome this code does not know reads as none. */
const openRequestSchema = z.object({
    id: z.string(),
    tenant_id: z.string(),
    prime_phone: z.string(),
    created_at: z.string(),
    checked_at: z.string().nullable(),
    outcome: z.string().nullable().transform((o) => PRIME_LINK_OUTCOMES.find((known) => known === o) ?? null),
    prime_shops: z.unknown(),
    kind: z.enum(["existing", "new"]),
    new_name: z.string().nullable(),
    new_state: z.string().nullable(),
    new_shop_name: z.string().nullable(),
    new_login_id: z.string().nullable(),
    approved_at: z.string().nullable(),
    /** The account the check found, the phone on it the code goes to, and the account a code proved. */
    prime_login_id: z.string().nullable(),
    code_phone: z.string().nullable(),
    code_verified_login: z.string().nullable(),
});
type OpenRequest = z.infer<typeof openRequestSchema>;

/** The open request as the check takes an existing account. */
function existingRow(open: OpenRequest, codeVerifiedLogin: string | null = open.code_verified_login): PrimeLinkRequestRow {
    return { id: open.id, tenant_id: open.tenant_id, prime_phone: open.prime_phone, kind: "existing", code_verified_login: codeVerifiedLogin };
}

/** What the Prime page shows: the link, or the store's open request and why it waits. */
type LinkState = {
    success: true;
    connected: boolean;
    request: {
        phone: string;
        outcome: PrimeLinkOutcome | null;
        checkedAt: string | null;
        shops?: PrimeShopChoice[];
        /** 'new': the store asked us to create its Prime account under `loginId`. */
        kind: "existing" | "new";
        loginId: string | null;
        /** needs_code: the phone on the Prime account, by its last two digits only (TI-R3-04), and where its code stands. */
        code?: { phone: string; sent: boolean; resendIn: number; sentAt: string | null };
    } | null;
};

/** The request as a code is sent or checked for it: only once the check found the account and its phone. */
function codeRequest(open: OpenRequest | null): PrimeCodeRequest | null {
    if (!open || open.kind !== "existing" || open.outcome !== "needs_code" || !open.prime_login_id || !open.code_phone) return null;
    return { id: open.id, tenant_id: open.tenant_id, prime_login_id: open.prime_login_id, code_phone: open.code_phone };
}

function refuse(status: number, code: string, headers?: Record<string, string>): NextResponse {
    return NextResponse.json({ success: false, code }, { status, headers });
}

async function openRequest(db: ServiceDb, tenantId: string): Promise<OpenRequest | null> {
    const { data, error } = await db
        .from("prime_link_requests")
        .select(
            "id, tenant_id, prime_phone, created_at, checked_at, outcome, prime_shops, kind, new_name, new_state, new_shop_name, new_login_id, approved_at, prime_login_id, code_phone, code_verified_login",
        )
        .eq("tenant_id", tenantId)
        .is("linked_at", null)
        .maybeSingle();
    if (error) throw new Error(`prime_link_requests read failed: ${error.message}`);
    return data ? openRequestSchema.parse(data) : null;
}

async function stateOf(db: ServiceDb, tenantId: string): Promise<LinkState> {
    if (await loadPrimeLink(db, tenantId)) return { success: true, connected: true, request: null };
    const open = await openRequest(db, tenantId);
    if (!open) return { success: true, connected: false, request: null };
    // The shops of an account are shown only while the store is choosing one of its own.
    const shops = open.outcome === "choose_shop" ? shopsSchema.safeParse(open.prime_shops) : null;
    const forCode = codeRequest(open);
    const code = forCode ? { phone: maskIraqiMobileLastTwo(forCode.code_phone) ?? "", ...(await primeLinkCodeState(db, forCode)) } : null;
    return {
        success: true,
        connected: false,
        request: {
            phone: open.prime_phone,
            outcome: open.outcome,
            checkedAt: open.checked_at,
            ...(shops?.success ? { shops: shops.data } : {}),
            kind: open.kind,
            loginId: open.new_login_id ?? null,
            ...(code ? { code } : {}),
        },
    };
}

type CodeSent = { ok: true } | { ok: false; code: string; response: NextResponse };

function notSent(status: number, code: string, headers?: Record<string, string>): CodeSent {
    return { ok: false, code, response: refuse(status, code, headers) };
}

/**
 * Sends the request's code within the limits: one a minute per request, a few
 * an hour per store, a few a day per store and phone, and the phone's
 * ceiling a day. The store's own limits come first: one it is over never
 * counts against the phone, so a store cannot spend the owner's share by
 * asking again and again. Refuses when the limiter cannot count. A store
 * locked out of the account's codes (its own ten wrong in a day, or thirty on
 * the account) gets no more: the request waits as code_locked for a super
 * admin. Staff hear of a lock and of a phone that had all its codes for the day.
 */
async function sendCode(db: ServiceDb, request: PrimeCodeRequest): Promise<CodeSent> {
    if (await primeLinkCodeLocked(db, request)) {
        await markPrimeLinkCodeLocked(db, request);
        await alertPrimeLinkCodes(db, "account_locked", request);
        return notSent(429, "code_account_locked");
    }
    const { resendIn } = await primeLinkCodeState(db, request);
    if (resendIn > 0) return notSent(429, "code_wait", { "Retry-After": String(resendIn) });
    const limits: { key: string; max: number; seconds: number; phoneDay?: true }[] = [
        { key: `prime-link-code:tenant:${request.tenant_id}`, max: CODE_SEND_TENANT_LIMIT, seconds: CODE_SEND_WINDOW_SECONDS },
        { key: `prime-link-code:store-phone-day:${request.tenant_id}:${primePhoneDigest(request.code_phone)}`, max: CODE_SEND_STORE_PHONE_DAY_LIMIT, seconds: CODE_SEND_DAY_SECONDS },
        { key: `prime-link-code:phone-day:${primePhoneDigest(request.code_phone)}`, max: CODE_SEND_PHONE_DAY_LIMIT, seconds: CODE_SEND_DAY_SECONDS, phoneDay: true },
    ];
    for (const { key, max, seconds, phoneDay } of limits) {
        const limit = await consumeRateLimit(key, max, seconds);
        if (limit.error) {
            reportOrderError(new Error(`Rate limiter unavailable: ${limit.error}`), { operation: "prime-link-code-rate-limit", tenantId: request.tenant_id });
            return notSent(503, "code_unavailable");
        }
        if (!limit.allowed) {
            if (phoneDay) await alertPrimeLinkCodes(db, "phone_day_cap", request);
            return notSent(429, "code_too_many", rateLimitHeaders(limit, max));
        }
    }
    const sent = await sendPrimeLinkCode(db, request);
    if (!sent.ok) {
        reportOrderError(new Error(`Prime link code not sent: ${sent.error}`), { operation: "prime-link-code-send", tenantId: request.tenant_id });
        return notSent(502, "code_send_failed");
    }
    return { ok: true };
}

/**
 * GET /api/prime/link — the store's Prime link as the Prime page shows it:
 * connected, or the open request and why it waits. Store admins only.
 */
async function handleGET(request: NextRequest) {
    const caller = await requireRequestCaller(request, "tenant-admin");
    if (!caller.ok) return caller.response;
    return NextResponse.json(await stateOf(createSupabaseServiceClient(), caller.tenantId));
}

/**
 * POST /api/prime/link — a store links its own Prime account (Fermi A3).
 *
 * - `{ phone }`: the phone of the store's Prime account. Saved as the store's
 *   request (one open request per store; a new number replaces the old one,
 *   and any code proof with it), then checked with Prime at once. When Prime
 *   lists the account, the store proves it is theirs (D-01): the code goes on
 *   WhatsApp to the phone ON the account right away (needs_code), or the
 *   request waits for a super admin when no code can go (needs_review) or
 *   wrong tries locked the store out of the account's codes (code_locked).
 * - `{ sendCode: true }`: send the code again (after the resend wait).
 * - `{ code }`: the code the store got. A right one keeps the proof and the
 *   check runs again, now linking (or asking which shop).
 * - `{ shopId }`: the shop the store picked when Prime listed several.
 * - `{ recheck: true }`: look at Prime again now.
 *
 * - `{ newAccount }`: the store has no Prime account and asks us to create
 *   one (name, phone, governorate, the login and password it will use in the
 *   Prime app). The password is kept only sealed (prime_saved_logins). Nothing
 *   is sent to Prime: the request waits for our team's approval in the admin
 *   app, and the prime-sync cron creates the account after it.
 *
 * Answers the same state as GET. A number that is not an Iraqi mobile is
 * refused with an Arabic message and nothing is saved. Prime not answering is
 * not a failure: the request waits as prime_down and the cron tries again.
 */
async function handlePOST(request: NextRequest) {
    const caller = await requireRequestCaller(request, "tenant-admin");
    if (!caller.ok) return caller.response;

    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ success: false, error: "Bad request" }, { status: 400 });
    const body = parsed.data;

    let phone: string | null = null;
    if ("phone" in body || "newAccount" in body) {
        phone = normalizeIraqiPhone("phone" in body ? body.phone : body.newAccount.phone);
        if (!IRAQI_MOBILE.test(phone)) {
            return NextResponse.json(
                { success: false, code: "bad_phone", error: "اكتب رقم موبايل عراقي، مثل 07801234567." },
                { status: 400 },
            );
        }
    }

    const limit = await consumeRateLimit(`prime-link:${caller.tenantId}`, CHECK_LIMIT, CHECK_WINDOW_SECONDS);
    if (!limit.allowed) {
        return NextResponse.json(
            { success: false, error: "حاولت هواية مرات. انتظر دقيقة وجرّب مرة ثانية." },
            { status: 429, headers: rateLimitHeaders(limit, CHECK_LIMIT) },
        );
    }

    const db = createSupabaseServiceClient();
    if (await loadPrimeLink(db, caller.tenantId)) return NextResponse.json(await stateOf(db, caller.tenantId));
    let open = await openRequest(db, caller.tenantId);

    if ("shopId" in body) {
        if (!open || open.outcome !== "choose_shop") {
            return NextResponse.json({ success: false, error: "No shop to choose" }, { status: 409 });
        }
        // A shop list from before codes, or for an account the store did not prove: check again (it asks for the code).
        if (open.kind === "existing" && !(open.prime_login_id && primeAccountProven(open.code_verified_login, open.prime_login_id))) {
            const client = getPrimeClient();
            if (client) await checkPrimeLinkRequest(db, client, existingRow(open));
            return NextResponse.json(await stateOf(db, caller.tenantId));
        }
        const linked = await linkPrimeRequest(db, open.id, body.shopId);
        if (linked === "unknown_shop") return NextResponse.json({ success: false, error: "Unknown shop" }, { status: 400 });
        return NextResponse.json(await stateOf(db, caller.tenantId));
    }

    if ("sendCode" in body) {
        const forCode = codeRequest(open);
        if (!forCode) return refuse(409, "no_code");
        const sent = await sendCode(db, forCode);
        if (!sent.ok) return sent.response;
        return NextResponse.json(await stateOf(db, caller.tenantId));
    }

    if ("code" in body) {
        const forCode = codeRequest(open);
        if (!open || !forCode) return refuse(409, "no_code");
        const limit = await consumeRateLimit(`prime-link-code-check:${caller.tenantId}`, CODE_CHECK_LIMIT, CODE_CHECK_WINDOW_SECONDS);
        if (limit.error) {
            reportOrderError(new Error(`Rate limiter unavailable: ${limit.error}`), { operation: "prime-link-code-rate-limit", tenantId: caller.tenantId });
            return refuse(503, "code_unavailable");
        }
        if (!limit.allowed) return refuse(429, "code_too_many", rateLimitHeaders(limit, CODE_CHECK_LIMIT));
        const typed = body.code.trim();
        if (!SIGNUP_CODE_PATTERN.test(typed)) return refuse(422, "code_wrong");
        const check = await checkPrimeLinkCode(db, forCode, typed);
        if (check === "wrong") return refuse(422, "code_wrong");
        if (check === "locked") return refuse(429, "code_locked");
        if (check === "account_locked") {
            await alertPrimeLinkCodes(db, "account_locked", forCode);
            return refuse(429, "code_account_locked");
        }
        if (check !== "ok") return refuse(410, "code_expired");
        // Proved: look at Prime again with the proof, which links (or asks which shop).
        const client = getPrimeClient();
        if (client) await checkPrimeLinkRequest(db, client, existingRow(open, forCode.prime_login_id));
        return NextResponse.json(await stateOf(db, caller.tenantId));
    }

    // An approved new account is being made at Prime: it cannot change under the cron.
    const creating = open?.kind === "new" && open.approved_at !== null && open.outcome !== "login_taken" && open.outcome !== "create_failed";
    if (phone && creating) {
        return NextResponse.json(
            { success: false, code: "creating", error: "دا نسوي حسابك ببرايم هسه، ما تكدر تغيّره." },
            { status: 409 },
        );
    }

    if ("newAccount" in body && phone) {
        const account = body.newAccount;
        const key = primeLoginKeyFromEnv();
        if (!key) {
            return NextResponse.json(
                { success: false, code: "closed", error: "فتح حساب جديد ببرايم بعده مو جاهز. جرّب بعدين." },
                { status: 503 },
            );
        }
        const { error: savedError } = await db.from("prime_saved_logins").upsert({
            tenant_id: caller.tenantId,
            login_id: account.loginId,
            password_sealed: sealPrimePassword(account.password, caller.tenantId, key),
            updated_at: new Date().toISOString(),
        });
        if (savedError) throw new Error(`prime_saved_logins write failed: ${savedError.message}`);
        // A login Prime refused after approval goes again as approved; anything else waits for our team.
        // Only the login may differ: our team approved this person and shop.
        const sameAccount =
            open?.kind === "new" &&
            open.prime_phone === phone &&
            open.new_name === account.name &&
            open.new_state === account.state &&
            open.new_shop_name === (account.shopName ?? account.name);
        const approvedAt = sameAccount && open?.outcome === "login_taken" ? open.approved_at : null;
        const fresh = {
            kind: "new",
            prime_phone: phone,
            requested_by: caller.userId,
            new_name: account.name,
            new_state: account.state,
            new_login_id: account.loginId,
            new_shop_name: account.shopName ?? account.name,
            approved_at: approvedAt,
            approved_by: null,
            create_sent_at: null,
            outcome: approvedAt ? null : "awaiting_approval",
            checked_at: null,
            prime_login_id: null,
            prime_name: null,
            prime_shop_id: null,
            prime_shops: null,
            ...NO_PROOF,
        };
        const write = open
            ? db.from("prime_link_requests").update(fresh).eq("id", open.id).is("linked_at", null)
            : db.from("prime_link_requests").insert({ tenant_id: caller.tenantId, ...fresh });
        const { error } = await write;
        if (error && error.code !== "23505") throw new Error(`prime_link_requests write failed: ${error.message}`);
        return NextResponse.json(await stateOf(db, caller.tenantId));
    }

    if (phone) {
        const fresh = {
            kind: "existing",
            new_name: null,
            new_state: null,
            new_login_id: null,
            new_shop_name: null,
            approved_at: null,
            approved_by: null,
            create_sent_at: null,
            prime_phone: phone,
            requested_by: caller.userId,
            outcome: null,
            checked_at: null,
            prime_login_id: null,
            prime_name: null,
            prime_shop_id: null,
            prime_shops: null,
            ...NO_PROOF,
        };
        const write = open
            ? db.from("prime_link_requests").update(fresh).eq("id", open.id).is("linked_at", null)
            : db.from("prime_link_requests").insert({ tenant_id: caller.tenantId, ...fresh });
        const { error } = await write;
        // 23505: the store's other tab saved a request a moment ago; check that one.
        if (error && error.code !== "23505") throw new Error(`prime_link_requests write failed: ${error.message}`);
        open = await openRequest(db, caller.tenantId);
    }
    if (!open) return NextResponse.json({ success: false, error: "No request to check" }, { status: 409 });
    // A new account is checked by the cron once our team approves it, not from here.
    if (open.kind === "new") return NextResponse.json(await stateOf(db, caller.tenantId));

    const client = getPrimeClient();
    const checked = client ? await checkPrimeLinkRequest(db, client, existingRow(open)) : null;
    // A number the store just typed: the code goes out now, while the store waits for it.
    // A code sent a moment ago for the same account is still the one to type.
    if (phone && checked?.outcome === "needs_code") {
        const forCode = codeRequest(await openRequest(db, caller.tenantId));
        if (forCode) {
            const sent = await sendCode(db, forCode);
            if (!sent.ok && sent.code !== "code_wait") return sent.response;
        }
    }
    return NextResponse.json(await stateOf(db, caller.tenantId));
}

export const GET = withFailureReport("api/prime/link GET", handleGET);
export const POST = withFailureReport("api/prime/link POST", handlePOST);
