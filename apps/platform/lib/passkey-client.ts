import { startAuthentication, startRegistration, WebAuthnError } from "@simplewebauthn/browser";
import type { PublicKeyCredentialCreationOptionsJSON, PublicKeyCredentialRequestOptionsJSON } from "@simplewebauthn/browser";
import { z } from "zod";

/**
 * Browser side of passkey sign-in: talks to /api/auth/passkey/* and to the
 * device's fingerprint, face or PIN prompt.
 */

export type PasskeyOutcome =
    | { ok: true }
    /**
     * `cancelled`: the person closed the prompt, so nothing is shown. `exists`: this device already has one.
     * `step_up`: the account must prove it is them first (components/auth/step-up-dialog.tsx).
     */
    | { ok: false, reason: "cancelled" | "exists" | "too_many" | "failed" | "step_up" };

/** True when this device can keep a passkey behind its own fingerprint, face or PIN. */
export async function devicePasskeyAvailable(): Promise<boolean> {
    if (typeof window === "undefined" || typeof window.PublicKeyCredential === "undefined") return false;
    return window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
}

const optionsReply = z.object({
    success: z.literal(true),
    // The server builds these with @simplewebauthn/server; the browser library reads them as is.
    data: z.object({ challenge_id: z.string().uuid(), options: z.record(z.string(), z.unknown()) }),
});

async function post(path: string, body?: unknown): Promise<Response> {
    return fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
}

/** The server wants the account to prove it is them before this change (lib/auth/step-up.ts). */
async function wantsStepUp(res: Response): Promise<boolean> {
    if (res.status !== 403) return false;
    const body: unknown = await res.clone().json().catch(() => null);
    return typeof body === "object" && body !== null && "error" in body && body.error === "step_up_required";
}

function failure(error: unknown): PasskeyOutcome {
    if (error instanceof WebAuthnError && error.code === "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED") return { ok: false, reason: "exists" };
    // The browser reports a closed or timed-out prompt as NotAllowedError (also AbortError when another prompt replaces it).
    if (error instanceof Error && (error.name === "NotAllowedError" || error.name === "AbortError")) return { ok: false, reason: "cancelled" };
    return { ok: false, reason: "failed" };
}

/** Signs in with a passkey; on success the session is in the cookies and the page should be loaded fresh. */
export async function signInWithPasskey(): Promise<PasskeyOutcome> {
    const start = await post("/api/auth/passkey/signin/options");
    if (start.status === 429) return { ok: false, reason: "too_many" };
    const parsed = optionsReply.safeParse(await start.json().catch(() => null));
    if (!parsed.success) return { ok: false, reason: "failed" };
    try {
        const optionsJSON = parsed.data.data.options as unknown as PublicKeyCredentialRequestOptionsJSON;
        const response = await startAuthentication({ optionsJSON });
        const done = await post("/api/auth/passkey/signin/verify", { challenge_id: parsed.data.data.challenge_id, response });
        if (done.status === 429) return { ok: false, reason: "too_many" };
        return done.ok ? { ok: true } : { ok: false, reason: "failed" };
    } catch (error) {
        return failure(error);
    }
}

/**
 * Makes a passkey on this device for the signed-in user. `stepUpToken` is the
 * proof the step-up dialog got; right after a password sign-in none is needed.
 */
export async function registerPasskey(stepUpToken?: string): Promise<PasskeyOutcome> {
    const proof = stepUpToken === undefined ? {} : { step_up_token: stepUpToken };
    const start = await post("/api/auth/passkey/register/options", proof);
    if (await wantsStepUp(start)) return { ok: false, reason: "step_up" };
    const parsed = optionsReply.safeParse(await start.json().catch(() => null));
    if (!parsed.success) return { ok: false, reason: "failed" };
    try {
        const optionsJSON = parsed.data.data.options as unknown as PublicKeyCredentialCreationOptionsJSON;
        const response = await startRegistration({ optionsJSON });
        const done = await post("/api/auth/passkey/register/verify", { challenge_id: parsed.data.data.challenge_id, response, ...proof });
        if (await wantsStepUp(done)) return { ok: false, reason: "step_up" };
        return done.ok ? { ok: true } : { ok: false, reason: "failed" };
    } catch (error) {
        return failure(error);
    }
}

const proofReply = z.object({ success: z.literal(true), data: z.object({ step_up_token: z.string().min(1) }) });

export type PasskeyProof = { ok: true; token: string } | { ok: false; reason: "cancelled" | "too_many" | "failed" };

/** Proves it is the signed-in user with one of their own passkeys; the token is a step-up proof. */
export async function proveWithPasskey(): Promise<PasskeyProof> {
    const start = await post("/api/auth/step-up/passkey/options");
    if (start.status === 429) return { ok: false, reason: "too_many" };
    const parsed = optionsReply.safeParse(await start.json().catch(() => null));
    if (!parsed.success) return { ok: false, reason: "failed" };
    try {
        const optionsJSON = parsed.data.data.options as unknown as PublicKeyCredentialRequestOptionsJSON;
        const response = await startAuthentication({ optionsJSON });
        const done = await post("/api/auth/step-up/passkey/verify", { challenge_id: parsed.data.data.challenge_id, response });
        const proof = proofReply.safeParse(await done.json().catch(() => null));
        return proof.success ? { ok: true, token: proof.data.data.step_up_token } : { ok: false, reason: "failed" };
    } catch (error) {
        const outcome = failure(error);
        return { ok: false, reason: !outcome.ok && outcome.reason === "cancelled" ? "cancelled" : "failed" };
    }
}

const listReply = z.object({
    success: z.literal(true),
    data: z.array(z.object({ id: z.string(), label: z.string(), created_at: z.string(), last_used_at: z.string().nullable() })),
});
export type PasskeySummary = z.infer<typeof listReply>["data"][number];

export async function listPasskeys(): Promise<PasskeySummary[]> {
    const reply = listReply.safeParse(await (await fetch("/api/auth/passkey")).json().catch(() => null));
    if (!reply.success) throw new Error("Could not load passkeys");
    return reply.data.data;
}

export async function deletePasskey(id: string, stepUpToken?: string): Promise<"removed" | "step_up" | "failed"> {
    const res = await fetch(`/api/auth/passkey?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: stepUpToken === undefined ? {} : { "x-step-up-token": stepUpToken },
    });
    if (await wantsStepUp(res)) return "step_up";
    return res.ok ? "removed" : "failed";
}
