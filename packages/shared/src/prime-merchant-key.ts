/**
 * A Prime login or phone in the one form stores are compared by: a phone as
 * 07XXXXXXXXX, anything else trimmed and lower-cased. Mirrors the database's
 * public.prime_merchant_key, which keys prime_connections for B5. The merchant
 * app and the admin console both compare Prime accounts with it.
 */
export function primeMerchantKey(login: string): string {
    const trimmed = login.trim().toLowerCase();
    const compact = trimmed.replace(/[\s-]/g, "");
    return /^(\+?964|00964|0)?7\d{9}$/.test(compact) ? `0${compact.slice(-10)}` : trimmed;
}
