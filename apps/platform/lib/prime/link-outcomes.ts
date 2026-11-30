/**
 * Why a store's Prime link request is still open (Fermi A3), as the database
 * keeps it on prime_link_requests.outcome:
 * - not_linked: Prime has not linked the account to our system yet;
 * - shared_account: another store uses the account or proved it is theirs, so our team decides;
 * - needs_code: Prime lists the account; the store proves it is theirs with the
 *   code we send on WhatsApp to the phone on the account (D-01);
 * - needs_review: no code can go to the account (no mobile on it at Prime, or
 *   WhatsApp codes are off), so a super admin checks it is the store's;
 * - code_locked: this store typed wrong codes for the account ten times within
 *   a day, or all stores thirty, so no code goes to it for this store: a super
 *   admin phones the number on the account before linking, or the store asks
 *   for a code again a day later;
 * - choose_shop: the account has several shops and the store picks one;
 * - no_shop: the account has no active shop at Prime;
 * - prime_down: Prime did not answer.
 * A request for a new Prime account (kind 'new') can also wait as:
 * - awaiting_approval: our team has not approved creating it yet;
 * - login_taken: Prime has another merchant with that login, so the store picks another;
 * - create_failed: Prime refused the account for another reason, so our team looks.
 * Shared by the server and the Prime page.
 */
export const PRIME_LINK_OUTCOMES = [
    "not_linked",
    "shared_account",
    "needs_code",
    "needs_review",
    "code_locked",
    "choose_shop",
    "no_shop",
    "prime_down",
    "awaiting_approval",
    "login_taken",
    "create_failed",
] as const;
export type PrimeLinkOutcome = (typeof PRIME_LINK_OUTCOMES)[number];
