import { z } from "zod";

/**
 * Browser side of "prove it is you again" (lib/auth/step-up.ts): what the
 * account can prove itself with, and the password and email ways to do it.
 * The passkey way is in lib/passkey-client.ts, next to the device prompt.
 */

const methodsReply = z.object({
    success: z.literal(true),
    data: z.object({ password: z.boolean(), passkey: z.boolean(), email: z.string().nullable() }),
});
export type StepUpMethods = z.infer<typeof methodsReply>["data"];

/** Throws when the server cannot say: the dialog then shows its error with a retry. */
export async function loadStepUpMethods(): Promise<StepUpMethods> {
    const res = await fetch("/api/auth/step-up", { cache: "no-store" });
    const reply = methodsReply.safeParse(await res.json().catch(() => null));
    if (!reply.success) throw new Error(`step-up methods unavailable (${res.status})`);
    return reply.data.data;
}

const proofReply = z.object({ success: z.literal(true), data: z.object({ step_up_token: z.string().min(1) }) });
const refusalReply = z.object({ success: z.literal(false), error: z.string() });

export type PasswordProof = { ok: true; token: string } | { ok: false; reason: "wrong" | "too_many" | "failed" };

/** Checks the account's current password; right, the token is a step-up proof for this session. */
export async function proveWithPassword(password: string): Promise<PasswordProof> {
    const res = await fetch("/api/auth/step-up", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
    });
    const body: unknown = await res.json().catch(() => null);
    const reply = proofReply.safeParse(body);
    if (reply.success) return { ok: true, token: reply.data.data.step_up_token };
    const refusal = refusalReply.safeParse(body);
    if (refusal.success && refusal.data.error === "wrong_password") return { ok: false, reason: "wrong" };
    if (res.status === 429) return { ok: false, reason: "too_many" };
    return { ok: false, reason: "failed" };
}

export type EmailLinkSent = { ok: true } | { ok: false; reason: "too_many" | "failed" };

/** Sends the password-reset email to the signed-in account's own address. */
export async function sendStepUpEmailLink(): Promise<EmailLinkSent> {
    const res = await fetch("/api/auth/step-up/email", { method: "POST", headers: { "Content-Type": "application/json" } });
    if (res.status === 429) return { ok: false, reason: "too_many" };
    return res.ok ? { ok: true } : { ok: false, reason: "failed" };
}
