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
// Only the code's hash is kept (prime_link_codes, server-only), bound to the
// request, the account and the phone; five wrong tries lock a code. The check
// (prime_link_code_check) keeps the proof on the request, and only then can
// the store's own link go through (link_prime_request).
// =====================================================================

import { createHash } from "node:crypto";
import { z } from "zod";
import { PLATFORM_WHATSAPP_TEMPLATES } from "@scheniders/shared/whatsapp-templates";
import { sendPlatformTemplate } from "@/lib/interakt";
import { reportOrderError } from "@/lib/order-telemetry";
import { primeMerchantKey } from "@/lib/prime/self-link";
import { SIGNUP_CODE_RESEND_SECONDS, SIGNUP_CODE_TTL_SECONDS, newSignupCode } from "@/lib/signup-phone-code";
import type { createSupabaseServiceClient } from "@/lib/supabase-server";

type ServiceDb = ReturnType<typeof createSupabaseServiceClient>;

/** How long a sent code can be typed: the signup template tells the reader the same. */
export const PRIME_CODE_TTL_SECONDS = SIGNUP_CODE_TTL_SECONDS;
/** The least time between two codes for one request. */
export const PRIME_CODE_RESEND_SECONDS = SIGNUP_CODE_RESEND_SECONDS;
/** Wrong tries that lock a code; prime_link_code_check counts them. */
export const PRIME_CODE_MAX_ATTEMPTS = 5;

/** The open request a code is for: the account the check found, and the phone on it. */
export type PrimeCodeRequest = { id: string; tenant_id: string; prime_login_id: string; code_phone: string };

/** What is stored and compared: the code tied to this request, account and phone. */
export function hashPrimeLinkCode(request: PrimeCodeRequest, code: string): string {
    return createHash("sha256")
        .update(`prime-link:${request.id}:${primeMerchantKey(request.prime_login_id)}:${request.code_phone}:${code}`)
        .digest("hex");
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

export const PRIME_CODE_CHECKS = ["ok", "wrong", "locked", "expired", "not_open"] as const;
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
