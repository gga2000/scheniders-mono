import type { Locale } from "@/lib/i18n";

/**
 * The sentence a merchant reads for an error that reached the screen as raw
 * text. Our own API routes, Supabase and the browser all refuse in English
 * ("Failed to fetch", "duplicate key value…"), which an Arabic screen used to
 * show as it was. A message already in Arabic passes through untouched, and an
 * English screen keeps the original, which says more.
 */
const ARABIC = /[\u0600-\u06FF]/;

/** First match wins, so the specific refusals stand above the general ones. */
const KNOWN: ReadonlyArray<readonly [RegExp, string]> = [
    [/failed to fetch|networkerror|network request failed|load failed|network down/i, "common.loadFailedOfflineHint"],
    [/store address is taken|slug taken/i, "errorText.addressTaken"],
    [/store address cannot be used/i, "errorText.addressReserved"],
    [/domain is already connected/i, "errorText.domainTaken"],
    [/already (been )?registered|email already belongs/i, "errorText.emailTaken"],
    [/invalid email|unable to validate email|email address .*invalid/i, "errorText.badEmail"],
    [/password should|weak password/i, "errorText.weakPassword"],
    [/captcha|security check/i, "errorText.captcha"],
    [/iraqi mobile|invalid phone/i, "errorText.badPhone"],
    [/receipt .* already imported/i, "errorText.statementTwice"],
    [/row count mismatch|total mismatch/i, "errorText.statementTotals"],
    [/message was just sent|confirmation is already being sent/i, "errorText.justSent"],
    [/no price left to discount/i, "errorText.noPriceToDiscount"],
    [/already handled/i, "errorText.alreadyHandled"],
    [/prime did not answer/i, "errorText.primeSilent"],
    [/\bAI (request|generation) failed/i, "errorText.aiFailed"],
    [/jwt|session (expired|missing|not found)|unauthori[sz]ed|not signed in|not authenticated/i, "errorText.session"],
    [/row-level security|permission denied|not authori[sz]ed|forbidden|admins only|not allowed|do not have permission/i, "errorText.notAllowed"],
    [/rate limit|too many|for security purposes/i, "errorText.tooMany"],
    [/duplicate key|already exists/i, "errorText.duplicate"],
    [/foreign key/i, "errorText.inUse"],
    [/exceeded the maximum allowed size|payload too large|entity too large/i, "errorText.tooLarge"],
    [/mime type|must be a pdf|unsupported file/i, "errorText.fileType"],
    [/timeout|timed out|canceling statement|aborted/i, "errorText.timeout"],
    [/not found|no rows|multiple \(or no\) rows/i, "errorText.notFound"],
    [/invalid|violates|bad request|missing /i, "errorText.invalid"],
];

/** Three words or more, or a code such as `seat_limit`: a machine's words, not a name someone typed. */
const MACHINE_TEXT = /[A-Za-z']+[^A-Za-z]+[A-Za-z']+[^A-Za-z]+[A-Za-z']+|^[a-z]+(_[a-z]+)+$|^[A-Z]+(_[A-Z]+)+$/;

export function errorText(message: string, language: Locale, t: (key: string) => string): string {
    if (language !== "ar" || ARABIC.test(message)) return message;
    const known = KNOWN.find(([pattern]) => pattern.test(message));
    if (known) return t(known[1]);
    return MACHINE_TEXT.test(message) ? t("common.loadFailedHint") : message;
}
