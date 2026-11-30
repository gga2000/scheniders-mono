// =====================================================================
// Iraqi mobile number — validate + normalize (EC23)
// =====================================================================
// COD only works if we can call the customer. The checkout server used to
// accept any string with ≥10 characters, so landlines, `0000000000`, and
// punctuation-laden junk became unconfirmable, undeliverable orders. This is
// the single source of truth for "is this a reachable Iraqi mobile" — usable
// by the storefront checkout now and the admin leads/orders later.
//
// An Iraqi mobile is country code 964 + a 10-digit national significant number
// beginning with 7 (locally written 07XX XXX XXXX). We accept the common ways a
// customer types it — with +964 / 00964, with or without the national leading
// 0, with spaces, dashes, or parens, in Latin, Arabic or Persian digits — and
// reject everything else.
// =====================================================================

/** Arabic-Indic (٠-٩) and Persian (۰-۹) digits as Latin 0-9; everything else unchanged. */
export function toLatinDigits(raw: string): string {
  return raw
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

/**
 * Normalize an Iraqi mobile to canonical local form `07XXXXXXXXX` (11 digits),
 * or return null when the input is not a valid Iraqi mobile.
 */
export function normalizeIraqiMobile(
  raw: string | null | undefined,
): string | null {
  if (!raw) return null;
  let d = toLatinDigits(raw).replace(/\D/g, "");
  if (d.startsWith("00964")) d = d.slice(5);
  else if (d.startsWith("964")) d = d.slice(3);
  if (d.startsWith("0")) d = d.slice(1);
  // National significant number: 7 followed by 9 digits (10 total).
  if (!/^7\d{9}$/.test(d)) return null;
  return `0${d}`;
}

/** True when `raw` is a reachable Iraqi mobile number. */
export function isValidIraqiMobile(raw: string | null | undefined): boolean {
  return normalizeIraqiMobile(raw) !== null;
}

/**
 * True when `phone` is a number a shopper can reach the shop on. Rejects
 * empty, too-short and obviously-placeholder values — e.g. a seed like
 * `9647700000000` whose long run of zeros marks it as fake. Conservative:
 * only < 8 digits or a run of 6+ identical digits is treated as a
 * placeholder, so real numbers (landlines and foreign ones too) are never
 * dropped. Every WhatsApp and call button the storefront renders decides
 * through this, and so does every health check that asks whether one
 * shows, so the two never disagree about a number.
 */
export function isPlausiblePhone(phone: string | null | undefined): boolean {
  if (!phone) return false;
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 8) return false;
  if (/(\d)\1{5,}/.test(digits)) return false;
  return true;
}

/**
 * The first of `numbers` a shopper can reach, in the order given, or null.
 * A blank or placeholder number is no number, so it hands the say to the
 * next one instead of hiding it: a placeholder left in the builder never
 * shadows the real number the merchant saved in Settings › Business.
 */
export function firstPlausiblePhone(...numbers: (string | null | undefined)[]): string | null {
  for (const n of numbers) {
    if (n && isPlausiblePhone(n)) return n;
  }
  return null;
}

/**
 * A phone number as the international digits `wa.me` and a `tel:+` link
 * take. The market is Iraq (country code 964), and merchants mostly store
 * local numbers with the leading 0, mobiles and landlines alike
 * (`0780 123 4567`, `01 555 1234`):
 *   - `00…` → the `00` IDD prefix dropped
 *   - already `964…` → unchanged
 *   - `0…` (local) → the 0 dropped, `964` put in front
 *   - anything else → as typed (taken as already international)
 * One rule for every link the storefront builds to the shop's number
 * (sections' `whatsappDigits`, the policy pages), so they never disagree.
 */
export function internationalPhoneDigits(phone: string): string {
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("964")) return digits;
  if (digits.startsWith("0")) return `964${digits.slice(1)}`;
  return digits;
}

/**
 * Display form of an Iraqi mobile for storefront chrome (footer, contact
 * cards): `0777 970 3832` — the national `07XX XXX XXXX` grouping Iraqi
 * readers expect, never raw E.164. Anything that is not an Iraqi mobile
 * (a landline, a foreign number) is returned trimmed and untouched, so the
 * caller can still render it.
 */
export function formatIraqiPhoneDisplay(raw: string): string {
  const local = normalizeIraqiMobile(raw);
  if (!local) return raw.trim();
  return `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`;
}

/**
 * The buyer's own number echoed back without exposing it whole: the
 * operator prefix and the last four digits stay readable (`0770 ••• 4567`)
 * so the buyer recognises it, the middle three are hidden so a screenshot
 * or a shoulder-surfer does not carry the full number. Null when the input
 * is not an Iraqi mobile — the caller then shows nothing.
 */
export function maskIraqiMobile(raw: string | null | undefined): string | null {
  const local = normalizeIraqiMobile(raw);
  if (!local) return null;
  return `${local.slice(0, 4)} ••• ${local.slice(7)}`;
}

/**
 * A number the viewer may not own, shown by its last two digits only
 * (`07•• ••• ••67`): the phone on a Prime account, to the store proving it
 * and to staff (TI-R3-04). Every Iraqi mobile starts 07, so two digits are
 * all it gives away, enough to tell the number apart from another without
 * handing over most of someone else's phone. Null when the input is not an
 * Iraqi mobile.
 */
export function maskIraqiMobileLastTwo(raw: string | null | undefined): string | null {
  const local = normalizeIraqiMobile(raw);
  if (!local) return null;
  return `07•• ••• ••${local.slice(9)}`;
}
