import { z } from "zod";
import { isEmailUnproven } from "@/lib/email-unproven";
import { supabase } from "@/lib/supabase";

/**
 * Browser side of confirming the email from inside an open shop
 * (components/auth/confirm-email-dialog.tsx): asking for the link, and finding
 * out that it was pressed on another device.
 */

export type ConfirmMail =
    | { ok: true; email: string }
    /** `step_up`: show "Confirm it's you" (purpose "email") and ask again with its token. */
    | { ok: false; reason: "step_up" | "confirmed" | "email_taken" | "invalid" | "too_many" | "failed" }
    /** The auth server's pause between two mails to one account. */
    | { ok: false; reason: "wait"; seconds: number };

const mailedReply = z.object({ success: z.literal(true), data: z.object({ email: z.string() }) });
const refusedReply = z.object({ success: z.literal(false), code: z.string(), retry_after: z.number().positive().optional() });

/** Mails the confirm link again (POST /api/auth/confirm-mail), or to `fix.email` after moving the account to it. */
export async function askForConfirmMail(fix?: { email: string; stepUpToken?: string }): Promise<ConfirmMail> {
    const res = await fetch("/api/auth/confirm-mail", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fix ? { email: fix.email, step_up_token: fix.stepUpToken } : {}),
    }).catch(() => null);
    const body: unknown = await res?.json().catch(() => null);
    const mailed = mailedReply.safeParse(body);
    if (mailed.success) return { ok: true, email: mailed.data.data.email };
    const refused = refusedReply.safeParse(body);
    if (!refused.success) return { ok: false, reason: "failed" };
    const { code, retry_after: seconds } = refused.data;
    if (code === "wait" && seconds !== undefined) return { ok: false, reason: "wait", seconds };
    if (code === "step_up_required") return { ok: false, reason: "step_up" };
    if (code === "confirmed" || code === "email_taken" || code === "invalid" || code === "too_many") return { ok: false, reason: code };
    return { ok: false, reason: "failed" };
}

/**
 * Asks the auth server whether the email is confirmed by now. When it is, the
 * session is renewed, and with it the copy of the account every page reads. No
 * answer changes nothing: the next look asks again.
 */
export async function takeEmailProof(): Promise<void> {
    const { data, error } = await supabase.auth.getUser();
    if (error || isEmailUnproven(data.user)) return;
    await supabase.auth.refreshSession();
}
