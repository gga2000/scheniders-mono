/**
 * What the database's `[[:space:]-]` removes inside a login on the live
 * project (ICU locale en-US, so `[[:space:]]` is ICU's u_isspace): tab to
 * carriage return, U+001C to the space, U+0085, U+00A0, U+1680, U+2000 to
 * U+200A, U+2028, U+2029, U+202F, U+205F and U+3000, with the hyphen. Not
 * U+FEFF, which JavaScript's `\s` would also take. A C-locale Postgres (the
 * local test server) leaves U+001C to U+001F, U+0085, U+00A0, U+2007 and
 * U+202F in place; production is what this follows.
 */
const SQL_SPACES = new Set<number>([
    0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x1c, 0x1d, 0x1e, 0x1f, 0x20, 0x85, 0xa0, 0x1680,
    0x2000, 0x2001, 0x2002, 0x2003, 0x2004, 0x2005, 0x2006, 0x2007, 0x2008, 0x2009, 0x200a,
    0x2028, 0x2029, 0x202f, 0x205f, 0x3000,
]);

/** btrim(): only the plain space (U+0020) comes off the ends. */
const SQL_BTRIM = /^ +| +$/g;

/**
 * A Prime login or phone in the one form stores are compared by: a phone as
 * 07XXXXXXXXX, anything else with its end spaces cut and lower-cased. The
 * same string the database's public.prime_merchant_key gives, which keys
 * prime_connections for B5: the merchant app and the admin console both
 * compare Prime accounts with it. Lower-casing matches the live database's
 * ICU for every letter it knows; letters added in Unicode 16 (which the
 * database's ICU predates) are lower-cased here and left as they are there.
 */
export function primeMerchantKey(login: string): string {
    const trimmed = login.replace(SQL_BTRIM, "").toLowerCase();
    const compact = [...trimmed].filter((ch) => ch !== "-" && !SQL_SPACES.has(ch.codePointAt(0) ?? -1)).join("");
    return /^(\+?964|00964|0)?7[0-9]{9}$/.test(compact) ? `0${compact.slice(-10)}` : trimmed;
}
