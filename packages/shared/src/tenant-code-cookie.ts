// A cookie that remembers which link of a store this browser came through:
// `<tenant id>.<code>`. The store is in it because stores can share one host
// locally, and a code of one must not be read on another.

export const tenantCodeCookieValue = (tenantId: string, code: string): string => `${tenantId}.${code}`;

/** The code this browser holds for this store, or null. */
export function codeFromTenantCookie(tenantId: string, value: string | null | undefined, isCode: (code: string) => boolean): string | null {
  const [shop, code] = (value ?? "").split(".");
  return shop === tenantId && code !== undefined && isCode(code) ? code : null;
}
