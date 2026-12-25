import { codeFromTenantCookie, tenantCodeCookieValue } from "./tenant-code-cookie";

// =====================================================================
// Sorry credit («رصيد ترضية»)
// =====================================================================
// A small amount a shop leaves on a customer's number after something went
// wrong (public.customer_credits). The checkout takes it off that number's
// next order by itself. The shop sends the customer a link, /c/<code>, so the
// order forms can say so before they order: a phone number alone is never
// answered, since anyone can type one.
// =====================================================================

/** Holds `<tenant id>.<code>`. Readable by the page, which asks the store about it only when it is there. */
export const CREDIT_COOKIE = "sb_credit";
/** The longest a credit can wait (customer_credit_rules.days). */
export const CREDIT_COOKIE_MAX_AGE = 365 * 24 * 60 * 60;

const CODE = /^[0-9a-f]{20}$/;

export const isCreditCode = (code: string): boolean => CODE.test(code);
export const creditLinkPath = (code: string): string => `/c/${code}`;
export const creditCookieValue = tenantCodeCookieValue;

/** The code this browser holds for this store, or null. */
export const creditCodeFromCookie = (tenantId: string, value: string | null | undefined): string | null =>
  codeFromTenantCookie(tenantId, value, isCreditCode);
