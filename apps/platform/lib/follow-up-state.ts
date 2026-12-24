// =============================================
// FOLLOW-UP STAMP
//
// Who last messaged the customer, written onto the order with every send (the
// cron, the dispatcher, the app's send route, wa.me links opened from the
// card). The card's WhatsApp strip (lib/orders/whatsapp-steps) reads it for
// sends that left no whatsapp_logs row: a person's own phone.
// =============================================

/** Name recorded for sends no person made — the webhook confirmation and the cron. */
export const AUTOMATION_SENDER_NAME = "الإرسال التلقائي";
/** Avatar sentinel for automated sends; `last_status_changed_by_avatar` uses the same one. */
export const BOT_AVATAR = "bot";

/** "manual" = a plain WhatsApp send with no template behind it. */
export type FollowUpKind = "reminder" | "discount" | "confirmation" | "manual";

/**
 * The statuses a message to the customer moves to `contacted`. Every other one
 * is past asking (confirmed, shipped, delivered, closed) and stays as it is.
 */
export const CONTACTABLE_STATUSES = ["new", "no_response", "pending_checkout", "suspended"] as const;

/** The four `orders` columns that record who last messaged the customer. */
export interface FollowUpStamp {
    last_followup_by_name: string;
    last_followup_by_avatar: string | null;
    last_followup_at: string;
    last_followup_type: FollowUpKind;
}

/**
 * Build the attribution write for one send. All four columns are always written
 * together: leaving the previous sender's name or avatar in place while the type
 * and time move on would credit this send to whoever sent the last one.
 */
export function followUpStamp(
    sender: { name: string; avatar?: string | null },
    type: FollowUpKind,
    at: Date = new Date(),
): FollowUpStamp {
    return {
        last_followup_by_name: sender.name,
        last_followup_by_avatar: sender.avatar || null,
        last_followup_at: at.toISOString(),
        last_followup_type: type,
    };
}

/** The stamp for a send made by automation rather than a person. */
export function automationFollowUpStamp(type: FollowUpKind, at: Date = new Date()): FollowUpStamp {
    return followUpStamp({ name: AUTOMATION_SENDER_NAME, avatar: BOT_AVATAR }, type, at);
}

/**
 * The name a signed-in sender is recorded under. Falls back to the email, the
 * same way status changes are attributed, so a profile without a display name
 * still leaves a name behind rather than no record at all.
 */
export function senderDisplayName(profile: { display_name?: string | null } | null | undefined, email?: string | null): string | undefined {
    return profile?.display_name?.trim() || email?.trim() || undefined;
}
