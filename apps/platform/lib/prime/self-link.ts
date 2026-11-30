import { z } from "zod";
import { normalizeIraqiMobile } from "@scheniders/shared";
import { primeMerchantKey } from "@scheniders/shared/prime-merchant-key";
import type { createSupabaseServiceClient } from "@/lib/supabase-server";
import { isPrimeUnreachable, PRIME_LOGIN_TAKEN, PrimeApiError, type PrimeClient, type PrimeMerchantAccount } from "@/lib/prime/client";
import type { PrimeLinkOutcome } from "@/lib/prime/link-outcomes";
import { openPrimePassword, primeLoginKeyFromEnv } from "@/lib/prime/login-seal";
import { primeLinkCodeLocked } from "@/lib/prime/link-code";
import { loadSignupWhatsApp } from "@/lib/signup-phone-code";

type ServiceDb = ReturnType<typeof createSupabaseServiceClient>;

/**
 * A store links its own Prime account (Fermi A3). The store's admin types the
 * phone of their Prime account; Prime lists the merchants it has linked to our
 * integrated system, and the one with that login or phone is theirs.
 *
 * Knowing an account's phone or login does not make it the store's (D-01):
 * before a store links an existing account by itself, it types the code we
 * send on WhatsApp to the phone ON that account (needs_code, lib/prime/link-code).
 * The proof stays on the request (code_verified_login), for that account only.
 *
 * - Proved, one active shop, and no other store uses or proved the account:
 *   the link is made at once (link_prime_request).
 * - Proved, several shops: the store picks one.
 * - Not proved yet: needs_code, or needs_review when no code can go (no
 *   mobile on the account, or WhatsApp codes are off), for a super admin,
 *   or code_locked when this store typed wrong codes for the account ten
 *   times within a day, or all stores thirty (a super admin phones the
 *   number on the account before linking).
 * - Anything else waits on the request with the reason, and the prime-sync
 *   cron looks again: not_linked until Prime links the account to our
 *   system, no_shop until it has an active shop, prime_down until Prime
 *   answers, needs_review until a code can go, code_locked until the day
 *   has passed (then needs_code). An account another store uses waits for
 *   our team (shared_account).
 * The cron never sends a code: a request it finds ready waits as needs_code
 * for the store to ask for one.
 */

/** Outcomes the cron looks at again by itself; the others wait on a person. */
export const PRIME_LINK_RECHECKED: readonly PrimeLinkOutcome[] = ["not_linked", "no_shop", "prime_down", "needs_review", "code_locked"];

export type PrimeShopChoice = { id: number; name: string };

export type PrimeLinkResult = { outcome: "connected" } | { outcome: PrimeLinkOutcome; shops?: PrimeShopChoice[] };

type PrimeRequestIds = { id: string; tenant_id: string; prime_phone: string };

/**
 * The open request the check works on.
 * - 'existing': the account Prime lists with the store's phone or login;
 *   `code_verified_login` is the account a right code proved.
 * - 'new': the account our create call made for the store
 *   (createPrimeMerchantForRequest), found by `new_login_id` only, and then
 *   needing no code. A phone match could be someone else's account (D-01).
 */
export type PrimeLinkRequestRow =
    | (PrimeRequestIds & { kind: "existing"; code_verified_login: string | null })
    | (PrimeRequestIds & { kind: "new"; new_login_id: string });

/** An approved request for a new Prime account: what to create, and the store's phone. */
export type PrimeNewMerchantRow = PrimeRequestIds & {
    new_name: string;
    new_state: string;
    new_login_id: string;
    new_shop_name: string;
    /** When this cron sent the create call; null until then (and after the store changes the request). */
    create_sent_at: string | null;
};

/**
 * The merchant whose login, or else whose phone, is this Prime phone. A login
 * names one account; a phone can sit on two, and then no account is picked
 * (our team sorts it out with Prime).
 */
export function findPrimeMerchant(merchants: PrimeMerchantAccount[], phone: string): PrimeMerchantAccount | null {
    const key = primeMerchantKey(phone);
    const active = merchants.filter((m) => m.active !== false);
    const byLogin = active.find((m) => primeMerchantKey(m.loginId) === key);
    if (byLogin) return byLogin;
    const byPhone = active.filter((m) => m.phone1 && primeMerchantKey(m.phone1) === key);
    return byPhone.length === 1 ? (byPhone[0] ?? null) : null;
}

/** The active merchant Prime lists under exactly this login (never a phone match). */
function findPrimeLogin(merchants: PrimeMerchantAccount[], loginId: string): PrimeMerchantAccount | null {
    const key = primeMerchantKey(loginId);
    return merchants.find((m) => m.active !== false && primeMerchantKey(m.loginId) === key) ?? null;
}

/**
 * Where the code that proves an account goes: the phone on the merchant at
 * Prime, or else its login when that is an Iraqi mobile. Null when neither is.
 */
export function primeCodePhone(merchant: PrimeMerchantAccount): string | null {
    return normalizeIraqiMobile(merchant.phone1) ?? normalizeIraqiMobile(merchant.loginId);
}

/** Whether a right code proved this very account for the request. */
export function primeAccountProven(provenLogin: string | null, loginId: string): boolean {
    return provenLogin !== null && primeMerchantKey(provenLogin) === primeMerchantKey(loginId);
}

const linkAnswerSchema = z.object({
    success: z.boolean(),
    error: z.string().optional(),
});

/**
 * Ask link_prime_request to make the link. `shopId` is the store's pick when
 * Prime listed several. Answers connected, shared_account (another store uses
 * the account: our team decides), needs_code (the database found no code
 * proof for this account: the store changed the request meanwhile), or a
 * refusal the caller reports.
 */
export async function linkPrimeRequest(
    db: ServiceDb,
    requestId: string,
    shopId: number | null,
): Promise<"connected" | "shared_account" | "unknown_shop" | "not_open" | "needs_code"> {
    const { data, error } = await db.rpc("link_prime_request", { _request_id: requestId, _shop_id: shopId });
    if (error) throw new Error(`link_prime_request failed: ${error.message}`);
    const answer = linkAnswerSchema.parse(data);
    if (answer.success) return "connected";
    if (answer.error === "shared_account" || answer.error === "unknown_shop" || answer.error === "needs_code") return answer.error;
    if (answer.error === "already_linked" || answer.error === "not_found") return "not_open";
    throw new Error(`link_prime_request refused: ${answer.error ?? "unknown"}`);
}

/** Keep what a check found on the request, while it is still open. */
async function saveCheck(db: ServiceDb, requestId: string, fields: Record<string, unknown>): Promise<void> {
    const { error } = await db
        .from("prime_link_requests")
        .update({ ...fields, checked_at: new Date().toISOString() })
        .eq("id", requestId)
        .is("linked_at", null);
    if (error) throw new Error(`prime_link_requests update failed: ${error.message}`);
}

/**
 * Check one open request against Prime and keep what was found on it. Makes
 * the link when nothing stands in the way, and never for an existing account
 * the store has not proved with a code. Prime being down is an outcome, not
 * an error: the form stays, and the cron tries again. Sends nothing.
 */
export async function checkPrimeLinkRequest(db: ServiceDb, client: PrimeClient, request: PrimeLinkRequestRow): Promise<PrimeLinkResult> {
    const save = (fields: Record<string, unknown>) => saveCheck(db, request.id, fields);

    let merchant: PrimeMerchantAccount | null;
    let shops: PrimeShopChoice[] = [];
    try {
        const merchants = await client.merchants();
        merchant = request.kind === "new" ? findPrimeLogin(merchants, request.new_login_id) : findPrimeMerchant(merchants, request.prime_phone);
        if (merchant) {
            shops = (await client.merchantShops(merchant.loginId))
                .filter((s) => s.active !== false)
                .map((s) => ({ id: s.id, name: s.name?.trim() || String(s.id) }));
        }
    } catch (err) {
        if (!isPrimeUnreachable(err)) throw err;
        await save({ outcome: "prime_down" });
        return { outcome: "prime_down" };
    }

    if (!merchant) {
        await save({ outcome: "not_linked", prime_login_id: null, prime_name: null, prime_shop_id: null, prime_shops: null });
        return { outcome: "not_linked" };
    }

    const { data: taken, error: takenError } = await db.rpc("prime_account_taken", {
        _tenant_id: request.tenant_id,
        _login: merchant.loginId,
    });
    if (takenError) throw new Error(`prime_account_taken failed: ${takenError.message}`);
    // An account we created for the store is its own; any other is proved with a code.
    const proven = request.kind === "new" || primeAccountProven(request.code_verified_login, merchant.loginId);
    const codePhone = primeCodePhone(merchant);
    const only = shops.length === 1 ? (shops[0]?.id ?? null) : null;
    const found = {
        prime_login_id: merchant.loginId,
        prime_name: merchant.name?.trim() || null,
        prime_shop_id: only,
        prime_shops: shops,
        // An account the store has not proved keeps the phone on it, whatever it waits on
        // (another store's, no shop, the code): where a code goes, and the number the console
        // shows staff by its last two digits, or null for "no mobile on the account". A proved
        // request keeps the phone its code went to.
        ...(proven ? {} : { code_phone: codePhone }),
    };

    if (taken !== true && shops.length > 0 && !proven) {
        // No code goes to a store locked out of the account's codes (its own ten wrong in a day,
        // or thirty on the account): a super admin decides.
        const waiting: PrimeLinkOutcome = (await primeLinkCodeLocked(db, { prime_login_id: merchant.loginId, tenant_id: request.tenant_id }))
            ? "code_locked"
            : codePhone !== null && (await loadSignupWhatsApp(db)).phone_code
              ? "needs_code"
              : "needs_review";
        await save({ ...found, outcome: waiting });
        return { outcome: waiting };
    }

    const outcome: PrimeLinkOutcome | null =
        taken === true ? "shared_account" : shops.length === 0 ? "no_shop" : shops.length > 1 ? "choose_shop" : null;
    await save({ ...found, outcome });
    if (outcome === "choose_shop") return { outcome, shops };
    if (outcome) return { outcome };

    const linked = await linkPrimeRequest(db, request.id, null);
    // A store that took the account a moment ago, or a request closed meanwhile.
    if (linked === "shared_account") return { outcome: "shared_account" };
    if (linked === "needs_code") return { outcome: "needs_code" };
    return { outcome: "connected" };
}

/** Whether Prime lists a merchant with exactly this login (not a phone match). */
function hasPrimeLogin(merchants: PrimeMerchantAccount[], loginId: string): boolean {
    const key = primeMerchantKey(loginId);
    return merchants.some((m) => primeMerchantKey(m.loginId) === key);
}

/**
 * Create the Prime account an approved new-account request asks for, then
 * link the store to it as for an existing account. Safe to run again: once the
 * create call was sent (create_sent_at), an account Prime lists under the login
 * is our earlier run's whose answer was lost, and is linked, not created twice.
 * Before that, a login Prime already lists belongs to someone else: it waits on
 * the store (login_taken) and is never linked. Prime refusing the login waits
 * on the store too, still marked as sent: our own earlier create may be the
 * one holding it. Any other refusal waits on our team (create_failed), clears
 * the mark (Prime created nothing) and is thrown for the report. Prime being
 * down waits for the next run.
 */
export async function createPrimeMerchantForRequest(
    db: ServiceDb,
    client: PrimeClient,
    request: PrimeNewMerchantRow,
    key: Buffer | null = primeLoginKeyFromEnv(),
): Promise<PrimeLinkResult> {
    const save = (fields: Record<string, unknown>) => saveCheck(db, request.id, fields);
    // Only Prime's calls can mean "Prime is down"; our own failures are thrown.
    const down = async (err: unknown): Promise<PrimeLinkResult> => {
        if (!isPrimeUnreachable(err)) throw err;
        await save({ outcome: "prime_down" });
        return { outcome: "prime_down" };
    };
    const listed = async (): Promise<boolean> => hasPrimeLogin(await client.merchants(), request.new_login_id);
    // Only a create we sent can have made the login; before that it is someone else's.
    const sentBefore = request.create_sent_at !== null;

    let exists: boolean;
    try {
        exists = await listed();
    } catch (err) {
        return down(err);
    }
    if (exists && !sentBefore) {
        await save({ outcome: "login_taken" });
        return { outcome: "login_taken" };
    }
    if (!exists) {
        if (!key) throw new Error("PRIME_LOGIN_KEY is not set: cannot open the saved Prime password");
        const { data: saved, error } = await db
            .from("prime_saved_logins")
            .select("login_id, password_sealed")
            .eq("tenant_id", request.tenant_id)
            .maybeSingle();
        if (error) throw new Error(`prime_saved_logins read failed: ${error.message}`);
        if (!saved || primeMerchantKey(saved.login_id) !== primeMerchantKey(request.new_login_id)) {
            throw new Error("No saved Prime password for this request's login");
        }
        const password = openPrimePassword(saved.password_sealed, request.tenant_id, key);
        // Marked before the call: if its answer is lost, the next run knows the login may be ours.
        const { error: markError } = await db
            .from("prime_link_requests")
            .update({ create_sent_at: new Date().toISOString() })
            .eq("id", request.id)
            .is("linked_at", null);
        if (markError) throw new Error(`prime_link_requests update failed: ${markError.message}`);
        try {
            await client.createMerchant({
                name: request.new_name,
                loginId: request.new_login_id,
                password,
                phone: request.prime_phone,
                state: request.new_state,
                shopName: request.new_shop_name,
            });
        } catch (err) {
            if (isPrimeUnreachable(err)) return down(err);
            const taken = err instanceof PrimeApiError && err.code === PRIME_LOGIN_TAKEN;
            let ours = false;
            if (taken && sentBefore) {
                // Taken by our own earlier try whose answer was lost: carry on and link it.
                try {
                    ours = await listed();
                } catch (again) {
                    return down(again);
                }
            }
            if (!ours) {
                // The login is taken and Prime does not list it yet: the mark stays, since our own
                // earlier create may be what took it. The store picking another login starts afresh.
                if (taken) {
                    await save({ outcome: "login_taken" });
                    return { outcome: "login_taken" };
                }
                // Prime refused outright: nothing was created, so a login it lists later is not ours.
                await save({ outcome: "create_failed", create_sent_at: null });
                throw err;
            }
        }
    }
    return checkPrimeLinkRequest(db, client, {
        id: request.id,
        tenant_id: request.tenant_id,
        prime_phone: request.prime_phone,
        kind: "new",
        new_login_id: request.new_login_id,
    });
}

/** An open request waiting on Prime is looked at again this often. */
export const PRIME_LINK_RECHECK_MS = 10 * 60 * 1000;
/** Requests one cron run looks at; the rest wait for the next run. */
const RECHECK_BATCH = 10;

export type PrimeLinkRecheckOutcome = { checked: number; connected: number; failed: number };

type RecheckRow = PrimeRequestIds & {
    kind: string;
    code_verified_login: string | null;
    new_name: string | null;
    new_state: string | null;
    new_login_id: string | null;
    new_shop_name: string | null;
    approved_at: string | null;
    create_sent_at: string | null;
};

/** The account to create, when the request is a complete, approved new-account request. */
function newMerchantRow(row: RecheckRow): PrimeNewMerchantRow | null {
    if (!row.approved_at || !row.new_name || !row.new_state || !row.new_login_id || !row.new_shop_name) return null;
    return {
        id: row.id,
        tenant_id: row.tenant_id,
        prime_phone: row.prime_phone,
        new_name: row.new_name,
        new_state: row.new_state,
        new_login_id: row.new_login_id,
        new_shop_name: row.new_shop_name,
        create_sent_at: row.create_sent_at,
    };
}

/**
 * The prime-sync cron's part (every 5 minutes): look again at open requests
 * that wait on Prime or on time (not_linked, no_shop, prime_down,
 * needs_review, code_locked, or never checked) and were last checked over 10
 * minutes ago, and link those Prime has caught up on and the store proved. An
 * existing account not proved yet moves to needs_code (a locked one once its
 * day has passed) and waits for the store: the cron sends no code and links
 * nothing unproved. Prime's merchant list is read once per run. One
 * request failing does not stop the others; `report` hears about it.
 */
export async function recheckPrimeLinkRequests(
    db: ServiceDb,
    client: PrimeClient,
    nowMs: number,
    report: (err: unknown, requestId: string) => void,
): Promise<PrimeLinkRecheckOutcome> {
    const before = new Date(nowMs - PRIME_LINK_RECHECK_MS).toISOString();
    const { data, error } = await db
        .from("prime_link_requests")
        .select("id, tenant_id, prime_phone, kind, code_verified_login, new_name, new_state, new_login_id, new_shop_name, approved_at, create_sent_at")
        .is("linked_at", null)
        .or(`outcome.is.null,outcome.in.(${PRIME_LINK_RECHECKED.join(",")})`)
        .or(`checked_at.is.null,checked_at.lt.${before}`)
        .order("checked_at", { ascending: true, nullsFirst: true })
        .limit(RECHECK_BATCH);
    if (error) throw new Error(`prime_link_requests read failed: ${error.message}`);

    let merchants: Promise<PrimeMerchantAccount[]> | null = null;
    const once: PrimeClient = { ...client, merchants: () => (merchants ??= client.merchants()) };
    const outcome: PrimeLinkRecheckOutcome = { checked: 0, connected: 0, failed: 0 };
    for (const row of (data ?? []) as RecheckRow[]) {
        try {
            // A new account is created only once our team approved it; after
            // creating, Prime's list is read afresh so the link is made this run.
            const fresh = row.kind === "new" ? newMerchantRow(row) : null;
            if (row.kind === "new" && !fresh) continue;
            const result = fresh
                ? await createPrimeMerchantForRequest(db, client, fresh)
                : await checkPrimeLinkRequest(db, once, {
                      id: row.id,
                      tenant_id: row.tenant_id,
                      prime_phone: row.prime_phone,
                      kind: "existing",
                      code_verified_login: row.code_verified_login,
                  });
            outcome.checked += 1;
            if (result.outcome === "connected") outcome.connected += 1;
        } catch (err) {
            outcome.failed += 1;
            report(err, row.id);
        }
    }
    return outcome;
}
