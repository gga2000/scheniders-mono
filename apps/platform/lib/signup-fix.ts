import type { Json } from "@scheniders/supabase";
import type { createSupabaseServiceClient } from "@/lib/supabase-server";

/**
 * A new merchant fixes the email or phone they mistyped on the sign-up page
 * (/api/auth/signup/fix). The account already exists, unconfirmed; only the
 * page that made it can ask, with the ticket lib/signup-wait.ts handed it.
 *
 * The email needs care. The admin API moves the account to the new address
 * but leaves the confirm link already mailed to the wrong one working: the
 * auth server finds the account by the link's token, never by the address.
 * Whoever owns the mistyped inbox could open it and walk into the shop. Only
 * a new confirm mail replaces that token, so the new address and the new
 * mail go together: if the mail does not go out, the account is put back on
 * its old address.
 */

type ServiceClient = ReturnType<typeof createSupabaseServiceClient>;

/** What the auth server waits between two confirm mails to one account when it does not say. */
export const CONFIRM_RESEND_FALLBACK_SECONDS = 60;

/**
 * How long until the auth server sends this account another confirm mail,
 * from its refusal ("... you can only request this after 37 seconds.").
 * Null for any other refusal.
 */
export function confirmResendWaitSeconds(error: { status?: number; code?: string; message: string }): number | null {
    if (error.status !== 429 && error.code !== "over_email_send_rate_limit") return null;
    const seconds = /after (\d+) seconds?/i.exec(error.message);
    if (!seconds) return CONFIRM_RESEND_FALLBACK_SECONDS;
    // At least one second, so the page never asks again at once.
    return Math.max(1, Number(seconds[1]));
}

type JsonObject = { [key: string]: Json | undefined };

function isJsonObject(value: Json | null | undefined): value is JsonObject {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * The store's two configs with the owner's fixed mobile as its WhatsApp,
 * written where sign-up wrote it: store_config.contact.whatsapp_number and,
 * like buildStarterStoreConfigV2, store_config_v2.commerce. A config that
 * is not there stays not there.
 */
export function storeConfigsWithPhone(
    storeConfig: Json | null,
    storeConfigV2: Json | null,
    phone: string,
): { store_config: Json | null; store_config_v2: Json | null } {
    const legacy = isJsonObject(storeConfig)
        ? { ...storeConfig, contact: { ...(isJsonObject(storeConfig.contact) ? storeConfig.contact : {}), whatsapp_number: phone } }
        : storeConfig;
    const v2 = isJsonObject(storeConfigV2)
        ? {
              ...storeConfigV2,
              commerce: {
                  ...(isJsonObject(storeConfigV2.commerce) ? storeConfigV2.commerce : {}),
                  whatsapp_number: phone,
                  enable_whatsapp_order: true,
              },
          }
        : storeConfigV2;
    return { store_config: legacy, store_config_v2: v2 };
}

/** Whether another account already signs in with this address. */
export async function emailInUse(db: ServiceClient, email: string, userId: string): Promise<boolean> {
    const { data, error } = await db.rpc("auth_email_in_use", { p_email: email, p_except_user_id: userId });
    if (error) throw new Error(`Email lookup failed: ${error.message}`);
    return data === true;
}

/**
 * Moves the account's sign-in email. The auth.users guard refuses any email
 * change the app did not allow in the last minute
 * (20261129224828_auth_email_identity_guard.sql), so the app allows this one
 * first; an allowance the change did not spend is taken back.
 */
async function setAccountEmail(db: ServiceClient, userId: string, email: string): Promise<void> {
    // The link mailed to the old address confirms the account until the new
    // one replaces it, so from here on "confirmed" alone no longer proves who
    // owns the address (auth_mailbox_proven reads this mark).
    const { error: allowError } = await db.from("auth_contact_writes").insert({ user_id: userId, kind: "email" });
    if (allowError) throw new Error(`Email change not allowed: ${allowError.message}`);
    const { error: authError } = await db.auth.admin.updateUserById(userId, { email, app_metadata: { signup_email_moved: true } });
    if (!authError) return;
    const { error: unspentError } = await db.from("auth_contact_writes").delete().eq("user_id", userId).eq("kind", "email");
    const unspent = unspentError ? ` (allowance not taken back: ${unspentError.message})` : "";
    throw new Error(`Account email not changed: ${authError.message}${unspent}`);
}

/**
 * The other copies of the owner's email: their profile's, and that of the
 * shops they run that still answer on the old address. A signed-in person
 * picks their own current shop, so the shops come from their memberships.
 */
async function setCopiesOfEmail(db: ServiceClient, userId: string, from: string, to: string): Promise<void> {
    const { error: profileError } = await db.from("user_profiles").update({ email: to }).eq("id", userId);
    if (profileError) throw new Error(`Profile email not changed: ${profileError.message}`);
    const { data: runs, error: runsError } = await db
        .from("tenant_members")
        .select("tenant_id")
        .eq("user_id", userId)
        .eq("role", "admin")
        .eq("status", "active");
    if (runsError) throw new Error(`Owner's stores not read: ${runsError.message}`);
    if (runs.length === 0) return;
    const { error: storeError } = await db
        .from("tenants")
        .update({ contact_email: to })
        .in("id", runs.map((run) => run.tenant_id))
        .eq("contact_email", from);
    if (storeError) throw new Error(`Store email not changed: ${storeError.message}`);
}

export type EmailChange = { ok: true } | { ok: false; confirmed: true } | { ok: false; waitSeconds: number } | { ok: false; error: Error };

/**
 * Moves an unconfirmed account from `from` to `to` and mails `to` a new
 * confirm link, which also retires the one mailed to `from`. When that old
 * link was opened in the moment between (the account would then be confirmed
 * for an address nobody proved), or the mail
 * cannot go out (the auth server's pause between two mails, or a failure),
 * everything goes back to `from`. A failure to go back is thrown: the
 * account is then half moved, and that is never kept quiet.
 */
export async function changeSignupEmail(
    db: ServiceClient,
    account: { userId: string; from: string; to: string },
    redirectTo: string,
): Promise<EmailChange> {
    const { userId, from, to } = account;
    let accountMoved = false;
    const back = async (cause: Error) => {
        try {
            // Nothing moved before the account did.
            if (!accountMoved) return;
            await setAccountEmail(db, userId, from);
            await setCopiesOfEmail(db, userId, to, from);
        } catch (revertError) {
            const detail = revertError instanceof Error ? revertError.message : String(revertError);
            throw new Error(`Signup email fix not undone after "${cause.message}": ${detail}`);
        }
    };

    try {
        await setAccountEmail(db, userId, to);
        accountMoved = true;
        await setCopiesOfEmail(db, userId, from, to);
    } catch (moveError) {
        const cause = moveError instanceof Error ? moveError : new Error(String(moveError));
        await back(cause);
        return { ok: false, error: cause };
    }

    // The auth server finds the account by the address, now `to`, and gives it a new token.
    const { error: sendError } = await db.auth.resend({ type: "signup", email: to, options: { emailRedirectTo: redirectTo } });
    if (!sendError) {
        const { data, error: readError } = await db.auth.admin.getUserById(userId);
        if (!readError && !data.user.email_confirmed_at) return { ok: true };
        // Nothing was mailed to a confirmed account; unknown counts as confirmed.
        await back(readError ? new Error(`Account not read again: ${readError.message}`) : new Error("The old link confirmed the account"));
        return readError ? { ok: false, error: new Error(`Account not read again: ${readError.message}`) } : { ok: false, confirmed: true };
    }

    const cause = new Error(`Confirm mail not sent: ${sendError.message}`);
    await back(cause);
    const waitSeconds = confirmResendWaitSeconds(sendError);
    return waitSeconds === null ? { ok: false, error: cause } : { ok: false, waitSeconds };
}
