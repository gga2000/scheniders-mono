/** What a route that waits for the email to be confirmed answers with (403). */
export const EMAIL_UNPROVEN = "email_unproven";

/**
 * Whether nobody has confirmed this account's email yet. A new shop opens
 * before its owner presses the mailed link; until then the account carries
 * this mark, which only the server writes (lib/auth/unproven-email.ts).
 */
export function isEmailUnproven(user: { app_metadata?: Record<string, unknown> } | null | undefined): boolean {
    return user?.app_metadata?.email_unproven === true;
}
