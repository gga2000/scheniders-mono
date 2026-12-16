/** The query that opens a shop's window over Merchants: /merchants?shop=100184. */
export const SHOP_PARAM = "shop";

/** An address that opens this shop's window over Merchants, by its number. */
export function shopWindowLink(origin: string, code: string): string {
  return `${origin}/merchants?${SHOP_PARAM}=${encodeURIComponent(code)}`;
}

/** The shop number a Merchants address asks to open, or null: digits only. */
export function shopCodeFrom(value: string | null): string | null {
  const code = value?.trim().replace(/^#/, "") ?? "";
  return /^\d{3,12}$/.test(code) ? code : null;
}
