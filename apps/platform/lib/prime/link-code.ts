// =====================================================================
// The code that proves a Prime account is the store's (D-01, Ali's pick)
// =====================================================================
// Before a store links an existing Prime account by itself, we send a 6-digit
// code on WhatsApp to the phone ON that account (primeCodePhone in
// self-link.ts), and the store types it back. It is the signup code system:
// the same approved template from Fermi's own number, the same code length,
// lifetime and resend wait, and it goes out only while the console's signup
// code switch is on (otherwise the request waits for our team, needs_review).
//
// Only an HMAC of the code is kept (prime_link_codes, server-only), keyed by a
// secret derived from the service-role key for this use alone and bound to
// the request, the account and the phone: a leaked row cannot be guessed
// back from its hash. Five wrong tries lock a code. Wrong tries count per
// asking store (TI-R3-03): ten by one store on one Prime account within a
// day, across its codes, lock that store's codes for the account, and thirty
// on the account by all stores lock them for every store
// (prime_link_code_locked_for, where both limits live; the migration
// 20261130031123 explains the numbers). A locked store gets no code and none
// passes for it, its request waits as code_locked, and only a super admin
// links it, after phoning the number on the account. Other stores' tries
// never count against a store's own ten, so a store typing someone else's
// account cannot lock its owner out. Tries on codes over a day old, or made
// before the account's last right code, no longer count, so the owner can
// prove it again. The check (prime_link_code_check) keeps the proof on the
// request, and only then can the store's own link go through
// (link_prime_request).
//
// Staff hear (alertPrimeLinkCodes, a Sentry warning) when a store is locked
// out of an account's codes and when a phone has had its codes for the day:
// either can mean a store is keeping the owner from proving their account.
// The alert names the stores and the last two digits of the phone, and the
// account only as a keyed digest, never its phone or login. Staff get one an
// hour per account, event and store, however often that store asks.
// =====================================================================

import { createHmac, hkdfSync } from "node:crypto";
import * as Sentry from "@sentry/nextjs";
import { z } from "zod";
import { PLATFORM_WHATSAPP_TEMPLATES } from "@scheniders/shared/whatsapp-templates";
import { env } from "@/lib/env";
import { sendPlatformTemplate } from "@/lib/interakt";
import { reportOrderError } from "@/lib/order-telemetry";
import { consumeRateLimit } from "@/lib/rate-limit";
import { primeMerchantKey } from "@scheniders/shared/prime-merchant-key";
import { SIGNUP_CODE_RESEND_SECONDS, SIGNUP_CODE_TTL_SECONDS, newSignupCode } from "@/lib/signup-phone-code";
import type { createSupabaseServiceClient } from "@/lib/supabase-server";

type ServiceDb = ReturnType<typeof createSupabaseServiceClient>;

/** How long a sent code can be typed: the signup template tells the reader the same. */
export const PRIME_CODE_TTL_SECONDS = SIGNUP_CODE_TTL_SECONDS;
/** The least time between two codes for one request. */
export const PRIME_CODE_RESEND_SECONDS = SIGNUP_CODE_RESEND_SECONDS;
/** Wrong tries that lock a code; prime_link_code_check counts them. */
export const PRIME_CODE_MAX_ATTEMPTS = 5;

/** HKDF purpose of the code key: no other use of the root secret shares it. */
const CODE_KEY_PURPOSE = "scheniders/platform/prime-link-code/v1";
/** HKDF purpose of the key that names an account in staff alerts. */
const ALERT_KEY_PURPOSE = "scheniders/platform/prime-link-alert/v1";

/** HKDF purpose of the key that names a phone in rate-limit keys. */
const PHONE_KEY_PURPOSE = "scheniders/platform/prime-link-phone/v1";

/** A key for one use, derived from the service-role key. Throws when it is not set. */
function derivedKey(purpose: string): Buffer {
    const root = env.SUPABASE_SERVICE_ROLE_KEY;
    if (!root) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set: cannot derive the Prime link keys");
    return Buffer.from(hkdfSync("sha256", root, Buffer.alloc(0), purpose, 32));
}

/** The key codes are hashed with. */
function codeKey(): Buffer {
    return derivedKey(CODE_KEY_PURPOSE);
}

/** The open request a code is for: the account the check found, and the phone on it. */
export type PrimeCodeRequest = { id: string; tenant_id: string; prime_login_id: string; code_phone: string };

/** What is stored and compared: an HMAC of the code tied to this request, account and phone. */
export function hashPrimeLinkCode(request: PrimeCodeRequest, code: string): string {
    return createHmac("sha256", codeKey())
        .update(`prime-link:${request.id}:${primeMerchantKey(request.prime_login_id)}:${request.code_phone}:${code}`)
        .digest("hex");
}

/**
 * Whether this store is locked out of this Prime account's codes: ten wrong
 * codes of its own within a day, or thirty on the account by all stores
 * (prime_link_code_locked_for, where the limits live).
 */
export async function primeLinkCodeLocked(db: ServiceDb, request: { prime_login_id: string; tenant_id: string }): Promise<boolean> {
    const { data, error } = await db.rpc("prime_link_code_locked_for", { _login: request.prime_login_id, _tenant_id: request.tenant_id });
    if (error) throw new Error(`prime_link_code_locked_for failed: ${error.message}`);
    return z.boolean().parse(data);
}

/**
 * The same value for every alert about one Prime account, from which neither
 * its phone nor its login can be worked back (a plain hash of a phone can).
 */
export function primeAccountDigest(loginId: string): string {
    return createHmac("sha256", derivedKey(ALERT_KEY_PURPOSE)).update(primeMerchantKey(loginId)).digest("hex").slice(0, 16);
}

/**
 * A phone as the code limiters name it (TI-R4-02): the same value for the same
 * phone, from which the phone cannot be worked back (a plain hash of a
 * phone can), so no rate-limit row holds another merchant's number.
 */
export function primePhoneDigest(phone: string): string {
    return createHmac("sha256", derivedKey(PHONE_KEY_PURPOSE)).update(phone).digest("hex").slice(0, 24);
}

export type PrimeCodeAlert = "account_locked" | "phone_day_cap";

const ALERT_WORDS: Record<PrimeCodeAlert, string> = {
    account_locked: "Prime link codes: a store is locked out of an account's codes after wrong tries in a day",
    phone_day_cap: "Prime link codes: a phone had all its codes for the day",
};

const tenantRowsSchema = z.array(z.object({ tenant_id: z.string() }));

/** Staff hear of each account, event and store once in this many seconds. */
const ALERT_EVERY_SECONDS = 60 * 60;

/**
 * Tells staff that a store is locked out of an account's codes, or that the
 * phone on it had its codes for the day, with the stores involved: those
 * that typed the wrong codes, or that had codes sent to the phone in the last
 * day. This reads across stores on purpose, for staff only, and takes only
 * their ids. A failed read still sends the alert, with this store and the
 * read's error. Once an hour per account, event and store: a store asking
 * again and again for a locked account sends staff one alert, and reads
 * nothing more, while each other store it locks out (or that meets the cap)
 * is heard of too. When the limiter cannot count, the alert goes, saying so.
 * Keys in `extra` avoid the words the Sentry scrubber blanks (phone, name…).
 */
export async function alertPrimeLinkCodes(db: ServiceDb, event: PrimeCodeAlert, request: PrimeCodeRequest): Promise<void> {
    const account = primeAccountDigest(request.prime_login_id);
    const once = await consumeRateLimit(`prime-link-alert:${account}:${event}:${request.tenant_id}`, 1, ALERT_EVERY_SECONDS);
    if (!once.allowed) return;
    const stores = new Set<string>([request.tenant_id]);
    const { data, error } =
        event === "account_locked"
            ? await db.rpc("prime_link_code_wrong_tries", { _login: request.prime_login_id })
            : await db
                  .from("prime_link_codes")
                  .select("tenant_id")
                  .eq("phone", request.code_phone)
                  .gte("created_at", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());
    if (!error) for (const row of tenantRowsSchema.parse(data ?? [])) stores.add(row.tenant_id);
    Sentry.captureMessage(ALERT_WORDS[event], {
        level: "warning",
        tags: { area: "prime-link-code", event },
        fingerprint: ["prime-link-code", event, account],
        extra: {
            account,
            number_last2: request.code_phone.slice(-2),
            tenant_ids: [...stores].sort(),
            asking_tenant_id: request.tenant_id,
            ...(error ? { lookup_error: error.message } : {}),
            ...(once.error ? { limiter_error: once.error } : {}),
        },
    });
}

/** The request waits as code_locked (no code goes; a super admin decides), while it is still open. */
export async function markPrimeLinkCodeLocked(db: ServiceDb, request: PrimeCodeRequest): Promise<void> {
    const { error } = await db
        .from("prime_link_requests")
        .update({ outcome: "code_locked", checked_at: new Date().toISOString() })
        .eq("id", request.id)
        .eq("tenant_id", request.tenant_id)
        .is("linked_at", null);
    if (error) throw new Error(`prime_link_requests update failed: ${error.message}`);
}

const latestCodeSchema = z
    .object({
        created_at: z.string(),
        expires_at: z.string(),
        attempts: z.number().int(),
        verified_at: z.string().nullable(),
        phone: z.string(),
        prime_login_id: z.string(),
    })
    .nullable();

export type PrimeCodeState = {
    /** A code the store can still type is out to the account's phone. */
    sent: boolean;
    /** Seconds until another code may go, or 0. */
    resendIn: number;
    /** When the latest code went out: a new one is a new value. */
    sentAt: string | null;
};

/** Where the request's latest code stands, for the Prime page and the resend wait. */
export async function primeLinkCodeState(db: ServiceDb, request: PrimeCodeRequest, nowMs: number = Date.now()): Promise<PrimeCodeState> {
    const { data, error } = await db
        .from("prime_link_codes")
        .select("created_at, expires_at, attempts, verified_at, phone, prime_login_id")
        .eq("request_id", request.id)
        .eq("tenant_id", request.tenant_id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
    if (error) throw new Error(`prime_link_codes read failed: ${error.message}`);
    const latest = latestCodeSchema.parse(data ?? null);
    if (!latest) return { sent: false, resendIn: 0, sentAt: null };
    const elapsed = (nowMs - Date.parse(latest.created_at)) / 1000;
    const resendIn = Math.max(0, Math.ceil(PRIME_CODE_RESEND_SECONDS - elapsed));
    const sent =
        latest.verified_at === null &&
        Date.parse(latest.expires_at) > nowMs &&
        latest.attempts < PRIME_CODE_MAX_ATTEMPTS &&
        latest.phone === request.code_phone &&
        primeMerchantKey(latest.prime_login_id) === primeMerchantKey(request.prime_login_id);
    return { sent, resendIn, sentAt: latest.created_at };
}

/**
 * Sends a new code to the phone on the account and records it. On a failed
 * send the record goes, so the store can ask again at once. The caller holds
 * the limits (resend wait, per store, per phone).
 */
export async function sendPrimeLinkCode(db: ServiceDb, request: PrimeCodeRequest): Promise<{ ok: true } | { ok: false; error: string }> {
    const code = newSignupCode();
    const { data: row, error: insertError } = await db
        .from("prime_link_codes")
        .insert({
            request_id: request.id,
            tenant_id: request.tenant_id,
            prime_login_id: request.prime_login_id,
            phone: request.code_phone,
            code_hash: hashPrimeLinkCode(request, code),
            expires_at: new Date(Date.now() + PRIME_CODE_TTL_SECONDS * 1000).toISOString(),
        })
        .select("id")
        .single();
    if (insertError) throw new Error(`Prime link code not recorded: ${insertError.message}`);
    const id = z.object({ id: z.string() }).parse(row).id;

    const sent = await sendPlatformTemplate({
        phone: request.code_phone,
        template: PLATFORM_WHATSAPP_TEMPLATES.signupCode,
        bodyValues: [code],
        buttonValues: { "0": [code] },
        label: "prime-link-code",
    });
    if (!sent.success) {
        const { error: deleteError } = await db.from("prime_link_codes").delete().eq("id", id);
        if (deleteError) throw new Error(`Unsent Prime link code not removed: ${deleteError.message}`);
        return { ok: false, error: sent.error ?? "send failed" };
    }
    const { error: updateError } = await db.from("prime_link_codes").update({ message_id: sent.messageId ?? null }).eq("id", id);
    if (updateError) {
        reportOrderError(new Error(`Prime link code message id not saved: ${updateError.message}`), {
            operation: "prime-link-code-message-id",
            tenantId: request.tenant_id,
        });
    }
    return { ok: true };
}

/** 'account_locked': this store is locked out of the account's codes; the request now waits as code_locked. */
export const PRIME_CODE_CHECKS = ["ok", "wrong", "locked", "expired", "not_open", "account_locked"] as const;
export type PrimeCodeCheck = (typeof PRIME_CODE_CHECKS)[number];

/** Checks a typed code; 'ok' keeps the proof on the request (prime_link_code_check). */
export async function checkPrimeLinkCode(db: ServiceDb, request: PrimeCodeRequest, code: string): Promise<PrimeCodeCheck> {
    const { data, error } = await db.rpc("prime_link_code_check", {
        _request_id: request.id,
        _tenant_id: request.tenant_id,
        _code_hash: hashPrimeLinkCode(request, code),
    });
    if (error) throw new Error(`prime_link_code_check failed: ${error.message}`);
    return z.enum(PRIME_CODE_CHECKS).parse(data);
}
