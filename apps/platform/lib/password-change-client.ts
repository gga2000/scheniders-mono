import { z } from "zod";

/**
 * Browser side of POST /api/auth/password: sets the signed-in account's new
 * password (the new-password page). A session that did not come from the
 * reset link is answered `step_up_required` until it proves it is the owner
 * (components/auth/step-up-dialog.tsx); `stepUpToken` is that proof.
 */

const savedReply = z.object({
    success: z.literal(true),
    data: z.object({
        /** The forgot-password link set it: the page then shows what else can open the account. */
        recovered: z.boolean(),
        /** How many passkeys a forgot-password reset took off; null when they could not be. */
        passkeys_removed: z.number().int().nullable(),
    }),
});
const refusedReply = z.object({ success: z.literal(false), code: z.string(), reasons: z.unknown().optional() });

export type PasswordSave = { ok: true; recovered: boolean; passkeysRemoved: number | null } | { ok: false; code: string; reasons: unknown };

export async function saveNewPassword(password: string, stepUpToken?: string): Promise<PasswordSave> {
    const res = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(stepUpToken === undefined ? { password } : { password, step_up_token: stepUpToken }),
    });
    const body: unknown = await res.json().catch(() => null);
    if (res.ok) {
        // The password is set either way; an answer it cannot read says nothing was removed.
        const saved = savedReply.safeParse(body);
        return saved.success
            ? { ok: true, recovered: saved.data.data.recovered, passkeysRemoved: saved.data.data.passkeys_removed }
            : { ok: true, recovered: false, passkeysRemoved: 0 };
    }
    const refused = refusedReply.safeParse(body);
    return refused.success ? { ok: false, code: refused.data.code, reasons: refused.data.reasons } : { ok: false, code: "failed", reasons: undefined };
}
