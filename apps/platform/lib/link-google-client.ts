import { z } from "zod";
import { supabase } from "@/lib/supabase";
import { googleLinkCallbackUrl } from "@/lib/auth/google-link-return";

/**
 * Browser side of linking Google to the signed-in account (Settings, and the
 * admin's Flow-A link). The server first checks this session proved it is
 * the owner (POST /api/auth/link-google); only then does Supabase's
 * linkIdentity send the browser to Google. `step_up` means show the
 * "Confirm it's you" dialog (purpose "google") and start again with its token.
 */

export type GoogleLinkStart = { outcome: "redirecting" } | { outcome: "step_up" } | { outcome: "failed"; message: string | null };

const refusalReply = z.object({ success: z.literal(false), error: z.string() });

async function allowGoogleLink(stepUpToken: string | undefined): Promise<"ok" | "step_up" | "failed"> {
    const res = await fetch("/api/auth/link-google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(stepUpToken === undefined ? {} : { step_up_token: stepUpToken }),
    }).catch(() => null);
    if (!res) return "failed";
    if (res.ok) return "ok";
    const refusal = refusalReply.safeParse(await res.json().catch(() => null));
    return refusal.success && refusal.data.error === "step_up_required" ? "step_up" : "failed";
}

export async function startGoogleLink(stepUpToken?: string): Promise<GoogleLinkStart> {
    const allowed = await allowGoogleLink(stepUpToken);
    if (allowed === "step_up") return { outcome: "step_up" };
    if (allowed === "failed") return { outcome: "failed", message: null };
    // Needs "Manual linking" on in Supabase Auth. Same auth user, so all the
    // account's data stays; Google becomes one more way to sign in.
    const { error } = await supabase.auth.linkIdentity({
        provider: "google",
        // Marked as a link's return, so a refusal comes back to Settings (lib/auth/google-link-return.ts).
        options: { redirectTo: googleLinkCallbackUrl(window.location.origin) },
    });
    return error ? { outcome: "failed", message: error.message } : { outcome: "redirecting" };
}
