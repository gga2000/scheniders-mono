// =====================================================================
// Gifts (T8): one buyer, another receiver.
// =====================================================================
// The order's own customer is the SENDER, so every confirmation keeps going
// to the order's phone. The receiver is the delivery contact on the courier
// export and the label, and is never messaged. These helpers are the single
// place that swaps the contact and the amount to collect, so the storefront,
// the dashboard and every export agree.
// =====================================================================

/** The occasions a gift store can offer. Fixed ids so a product's tags
 *  survive the merchant renaming, reordering or hiding a tile. */
export const GIFT_OCCASION_IDS = [
  "birthday",
  "baby",
  "grad",
  "love",
  "wedding",
  "eid",
  "mother",
  "thanks",
  "get_well",
] as const;

export type GiftOccasionId = (typeof GIFT_OCCASION_IDS)[number];

export const GIFT_OCCASION_LABELS: Record<GiftOccasionId, { ar: string; en: string; ku: string }> = {
  birthday: { ar: "عيد ميلاد", en: "Birthday", ku: "ڕۆژی لەدایکبوون" },
  baby: { ar: "مولود جديد", en: "New baby", ku: "منداڵی تازە" },
  grad: { ar: "تخرّج", en: "Graduation", ku: "دەرچوون" },
  love: { ar: "حب واعتذار", en: "Love and sorry", ku: "خۆشەویستی و داوای لێبوردن" },
  wedding: { ar: "زواج", en: "Wedding", ku: "هاوسەرگیری" },
  eid: { ar: "عيد", en: "Eid", ku: "جەژن" },
  mother: { ar: "عيد الأم", en: "Mother's day", ku: "ڕۆژی دایک" },
  thanks: { ar: "شكر", en: "Thank you", ku: "سوپاس" },
  get_well: { ar: "سلامتك", en: "Get well", ku: "چاکبوونەوە" },
};

export function isGiftOccasionId(value: unknown): value is GiftOccasionId {
  return typeof value === "string" && (GIFT_OCCASION_IDS as readonly string[]).includes(value);
}

/** Keeps only known occasion ids, once each, in catalogue order. */
export function cleanOccasions(value: unknown): GiftOccasionId[] {
  if (!Array.isArray(value)) return [];
  const set = new Set(value.filter(isGiftOccasionId));
  return GIFT_OCCASION_IDS.filter((id) => set.has(id));
}

/** The card holds 140 characters, counted as the shopper sees them. */
export const GIFT_MESSAGE_MAX = 140;

/** The card text as stored: plain text, control characters dropped, line
 *  breaks kept (at most two in a row), trimmed, cut to 140 characters.
 *  Escaping is the job of whatever shows it (React text, the print slip). */
export function normalizeGiftMessage(value: unknown): string {
  if (typeof value !== "string") return "";
  const printable = Array.from(value.replace(/\r\n?/g, "\n"))
    .filter((ch) => ch === "\n" || (ch.charCodeAt(0) >= 32 && ch.charCodeAt(0) !== 127))
    .join("");
  const clean = printable.replace(/\n{3,}/g, "\n\n").trim();
  return Array.from(clean).slice(0, GIFT_MESSAGE_MAX).join("").trim();
}

/** Who pays for a gift: the sender by transfer before it goes out, or the
 *  receiver on delivery. */
export type GiftPayer = "sender" | "recipient";

export function isGiftPayer(value: unknown): value is GiftPayer {
  return value === "sender" || value === "recipient";
}

/** The card's signature when the sender hides their name. */
export const GIFT_ANONYMOUS_SIGNATURE = { ar: "من شخص يحبك", en: "From someone who loves you", ku: "لە کەسێک کە خۆشی دەوێیت" };

/** The gift fields an order row carries (all optional on older rows). */
export interface GiftOrderFields {
  is_gift?: boolean | null;
  recipient_name?: string | null;
  recipient_phone?: string | null;
  payer?: string | null;
}

/** True when the order goes to someone other than the buyer. */
export function isGiftDelivery(order: GiftOrderFields): boolean {
  return order.is_gift === true && !!order.recipient_name?.trim() && !!order.recipient_phone?.trim();
}

/** The person the courier meets: the receiver on a gift, else the customer.
 *  On a gift the second number is the sender's, for when the receiver does
 *  not answer at the door. */
export function deliveryContact(
  order: GiftOrderFields & { customer_name?: string | null; phone?: string | null; secondary_phone?: string | null },
): { name: string; phone: string; secondary: string } {
  if (isGiftDelivery(order)) {
    return {
      name: order.recipient_name?.trim() ?? "",
      phone: order.recipient_phone?.trim() ?? "",
      secondary: order.phone ?? "",
    };
  }
  return { name: order.customer_name ?? "", phone: order.phone ?? "", secondary: order.secondary_phone ?? "" };
}

/** What the courier collects: nothing when the sender pays by transfer
 *  first, else the usual amount. */
export function amountToCollect(order: GiftOrderFields, amount: number): number {
  return giftPaidBySender(order) ? 0 : amount;
}

/** A gift the sender pays for by transfer before it goes out. */
export function giftPaidBySender(order: GiftOrderFields): boolean {
  return order.is_gift === true && order.payer === "sender";
}
