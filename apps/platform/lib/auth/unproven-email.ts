import { NextResponse } from "next/server";
import { z } from "zod";
import { EMAIL_UNPROVEN } from "@/lib/email-unproven";
import { reportOrderError } from "@/lib/order-telemetry";
import { changeSignupEmail, confirmResendWaitSeconds, type EmailChange } from "@/lib/signup-fix";
import type { createSupabaseServiceClient } from "@/lib/supabase-server";

/**
 * A new shop opens before its owner confirms the email (Ali's vote, 25 Dec
 * 2026). The auth server lets a password in only on a confirmed email, so it
 * is told the email is confirmed, and a mark on the account
 * (app_metadata.email_unproven, lib/email-unproven.ts) keeps the truth: nobody
 * has proven the address yet. It may be mistyped, or somebody else's.
 *
 * While the mark is there, no staff is added (/api/team/invite,
 * /api/auth/create-user) and neither the password (/api/auth/password) nor
 * the email changes. "Confirmed" alone therefore proves nothing about a
 * mailbox any more; auth_mailbox_proven does.
 *
 * The mark goes when the mailed link is pressed (proveEmailByLink), when a new
 * password is set through a mailed link (recordMailboxProven), or when the
 * address's own Google account signs in (claimUnprovenAccount).
 *
 * Database side: migration 20261225134500_open_shop_before_email_proof.sql.
 */

type ServiceClient = ReturnType<typeof createSupabaseServiceClient>;

/** Lets the owner of an account sign-up has just made in. False when the account is not one of those. */
export async function openUnprovenAccount(db: ServiceClient, userId: string): Promise<boolean> {
    const { data, error } = await db.rpc("auth_open_unproven_account", { p_user_id: userId });
    if (error) throw new Error(`Unproven account not opened: ${error.message}`);
    return z.boolean().parse(data);
}

async function closeUnprovenAccount(db: ServiceClient, userId: string, newAddress: boolean): Promise<boolean> {
    const { data, error } = await db.rpc("auth_close_unproven_account", { p_user_id: userId, p_new_address: newAddress });
    if (error) throw new Error(`Unproven account not closed: ${error.message}`);
    return z.boolean().parse(data);
}

/**
 * Runs `mail` while the auth server holds the account unconfirmed, the only
 * way it mails a confirm link, then opens the account again whatever came of
 * it. Null, with nothing mailed, when the email was proven in the meantime.
 * The auth server's minute between two mails does not hold for a `newAddress`.
 */
async function mailWhileClosed<T>(db: ServiceClient, account: { userId: string; newAddress: boolean }, mail: () => Promise<T>): Promise<T | null> {
    if (!(await closeUnprovenAccount(db, account.userId, account.newAddress))) return null;
    try {
        return await mail();
    } finally {
        await openUnprovenAccount(db, account.userId);
    }
}

/**
 * Mails a new account its confirm link and says whether it went out. A
 * failure is reported and never thrown: the shop is made all the same, and
 * its owner can ask for the mail again.
 */
export async function mailSignupLink(db: ServiceClient, email: string, redirectTo: string): Promise<boolean> {
    try {
        const { error } = await db.auth.resend({ type: "signup", email, options: { emailRedirectTo: redirectTo } });
        if (error) throw new Error(error.message);
        return true;
    } catch (cause) {
        const detail = cause instanceof Error ? cause.message : String(cause);
        reportOrderError(new Error(`Sign-up confirm mail not sent: ${detail}`), { operation: "signup-confirm-mail" });
        return false;
    }
}

export type MailAgain = { sent: true } | { sent: false; proven: true } | { sent: false; waitSeconds: number } | { sent: false; error: Error };

/** Mails the confirm link again. The ones mailed before keep working. */
export async function mailConfirmLinkAgain(db: ServiceClient, account: { userId: string; email: string }, redirectTo: string): Promise<MailAgain> {
    const answer = await mailWhileClosed(db, { userId: account.userId, newAddress: false }, () =>
        db.auth.resend({ type: "signup", email: account.email, options: { emailRedirectTo: redirectTo } }),
    );
    if (answer === null) return { sent: false, proven: true };
    if (!answer.error) return { sent: true };
    const waitSeconds = confirmResendWaitSeconds(answer.error);
    return waitSeconds === null ? { sent: false, error: new Error(`Confirm mail not sent: ${answer.error.message}`) } : { sent: false, waitSeconds };
}

/** Moves an unproven account to another address and mails that one its link, at once; links mailed to the old address stop working. */
export async function changeUnprovenEmail(
    db: ServiceClient,
    account: { userId: string; from: string; to: string },
    redirectTo: string,
): Promise<EmailChange> {
    const change = await mailWhileClosed(db, { userId: account.userId, newAddress: true }, () => changeSignupEmail(db, account, redirectTo));
    return change ?? { ok: false, confirmed: true };
}

const pressedLinkSchema = z.discriminatedUnion("link", [
    z.object({ link: z.literal("proven"), user_id: z.uuid() }),
    /** Older than 7 days, or mailed to an address the account has left. */
    z.object({ link: z.literal("stale") }),
    /** Not mailed for an open, unproven account: the auth server knows it, or nobody does. */
    z.object({ link: z.literal("unknown") }),
]);
export type PressedLink = z.infer<typeof pressedLinkSchema>;

/**
 * Someone pressed the link of a confirm mail: whether it proves an account's
 * email, which then loses its mark. It opens no account. The auth server would
 * sign in whoever presses it, and with a mistyped address that is a stranger.
 */
export async function proveEmailByLink(db: ServiceClient, token: string): Promise<PressedLink> {
    const { data, error } = await db.rpc("auth_prove_email_by_link", { p_token: token });
    if (error) throw new Error(`Mailed link not checked: ${error.message}`);
    return pressedLinkSchema.parse(data);
}

/**
 * The address's own Google account signed in to an unproven account. The
 * mailbox is proven, but someone else may have signed up with it and still
 * know the password, so every way in set up before goes; only `sessionId`
 * stays signed in. False when there was nothing to claim.
 */
export async function claimUnprovenAccount(db: ServiceClient, userId: string, sessionId: string): Promise<boolean> {
    const { data, error } = await db.rpc("auth_claim_unproven_account", { p_user_id: userId, p_session_id: sessionId });
    if (error) throw new Error(`Unproven account not claimed: ${error.message}`);
    return z.boolean().parse(data);
}

/** The refusal of what waits for the email; the app's pages answer it with the confirm window. */
export function emailUnprovenRefusal(): NextResponse {
    return NextResponse.json({ success: false, code: EMAIL_UNPROVEN, error: "أكّد إيميلك أول، وبعدها جرّب مرة ثانية." }, { status: 403 });
}
