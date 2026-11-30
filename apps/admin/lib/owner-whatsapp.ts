import { normalizeIraqiMobile } from "@scheniders/shared";

/**
 * A shop owner's WhatsApp, for a message staff write on the money desk ("Ask
 * the shop" on a receipt, a payment reminder). One normaliser for both: the
 * shared Iraqi mobile rule (packages/shared/src/phone.ts), which reads +964,
 * 00964, 07…, spaces and Arabic digits, and refuses a landline or a typo.
 */

/** The owner's number as wa.me wants it (9647XXXXXXXXX), or null when it is not an Iraqi mobile. */
export function ownerWhatsAppNumber(raw: string | null | undefined): string | null {
  const local = normalizeIraqiMobile(raw);
  return local ? `964${local.slice(1)}` : null;
}

/** A WhatsApp chat with `number`, the message `text` ready to send. */
export function whatsAppChatLink(number: string, text: string): string {
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}
