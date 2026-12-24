import { isValidIraqiMobile, normalizeIraqiMobile, toLatinDigits } from "@scheniders/shared/phone";
import type { Lead } from "@/types/leads";

/** A mobile as 07XXXXXXXXX; anything else as its digits, so a half-typed number stays as typed. */
export function normalizeIraqiPhone(input: string): string {
  return normalizeIraqiMobile(input) ?? toLatinDigits(input).replace(/\D/g, "");
}

export const isValidIraqiPhone = isValidIraqiMobile;

/** First usable phone for a lead (page phone, else first additional number). */
export function leadPhone(lead: Lead): string | null {
  return (
    lead.page_phone?.trim() ||
    lead.phone_numbers?.find((p) => p.number?.trim())?.number?.trim() ||
    null
  );
}

/** Convert an Iraqi number to international digits (9647XXXXXXXXX) for wa.me. */
export function toIntlIraqi(raw: string): string | null {
  const local = normalizeIraqiMobile(raw);
  return local ? `964${local.slice(1)}` : null;
}
