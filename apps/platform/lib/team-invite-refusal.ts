/*
 * Why an invite link does not work. Apart from lib/team-invites.ts, which is
 * server only: the join page in the browser reads these.
 */

/** What accept_team_invite answers when it does not add the person. */
export type InviteRefusal = "not_found" | "used" | "revoked" | "expired";

export const INVITE_REFUSAL_MESSAGE: Record<InviteRefusal, string> = {
    not_found: "رابط الدعوة مو صحيح. اطلب رابط جديد من صاحب المتجر.",
    used: "هذا الرابط مستعمل من قبل. اطلب رابط جديد من صاحب المتجر.",
    revoked: "صاحب المتجر ألغى هاي الدعوة.",
    expired: "هذا الرابط خلص وقته (يشتغل 7 أيام). اطلب رابط جديد من صاحب المتجر.",
};

export function isInviteRefusal(value: unknown): value is InviteRefusal {
    return typeof value === "string" && value in INVITE_REFUSAL_MESSAGE;
}
