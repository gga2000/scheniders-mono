// =====================================================================
// WhatsApp deep-link helper
// =====================================================================
// Builds `https://wa.me/<phone>?text=<encoded message>` links so product
// cards + PDP buy boxes can offer a one-tap "Order via WhatsApp" CTA.
//
// Phone is normalised to digits-only (the wa.me redirect ignores
// punctuation but mobile WhatsApp clients are pickier).
//
// Templates are locale-aware: Arabic locale gets the Arabic copy, every
// other locale falls back to English.
// =====================================================================

import {
  firstPlausiblePhone,
  internationalPhoneDigits,
  isPlausiblePhone,
  normalizeIraqiMobile,
  parseStoreContact,
} from "@scheniders/shared";
import type { LocaleCode } from "@scheniders/shared";

export interface WhatsappProductInfo {
  name: string;
  /** EC26: the chosen variant (e.g. "Red / L") — appended to the product name. */
  variant?: string | null;
  price?: string | number | null;
  url?: string;
}

/** A line in a full-order WhatsApp message. */
export interface WhatsappOrderItem {
  name: string;
  variant?: string | null;
  quantity: number;
}

/**
 * The total of a full-order WhatsApp message, as the order summary beside
 * it shows it: with the delivery fee counted, or before delivery while the
 * shop's governorates pay differently and none is picked (quoteDelivery).
 * A total before delivery reads «المجموع بدون التوصيل», as the summary's
 * does, so the shop never takes it for what the shopper pays.
 */
export interface WhatsappOrderTotal {
  /** The amount, formatted with its currency. */
  amount: string;
  /** True when the delivery fee is counted in `amount`. */
  withDelivery: boolean;
}

/** Optional delivery details to include in a full-order WhatsApp message. */
export interface WhatsappCustomerInfo {
  name?: string;
  phone?: string;
  governorate?: string;
  area?: string;
  address?: string;
}

const TEMPLATES: Record<"en" | "ar", string> = {
  en: "Hi! I want to order:\n{product_name}\n{product_url}\nPrice: {price}",
  ar: "هلا، أريد أطلب:\n{product_name}\n{product_url}\nالسعر: {price}",
};

function pickTemplate(locale: LocaleCode): string {
  if (locale !== "en") return TEMPLATES.ar;
  return TEMPLATES.en;
}

function formatPrice(price: WhatsappProductInfo["price"]): string {
  if (price === null || price === undefined || price === "") return "";
  if (typeof price === "number") {
    // No currency code — the caller is expected to pass a formatted
    // string when they want a currency. Sections that already produce
    // "12,000 IQD" pass the formatted string directly.
    return String(price);
  }
  return price;
}

/**
 * The contact shape we read off the tenant. The storefront passes the full
 * tenant (which carries `store_config`), but sections are typed against
 * `BaseTenant` (no `store_config`), so we read defensively via `unknown`.
 */
interface TenantContactShape {
  /** V2 config — the store builder's single source of truth (S3-01).
   *  `contact` is the structured "who contacts you" config (P4), validated
   *  by `parseStoreContact`; the raw jsonb is never trusted as-is. */
  store_config_v2?: {
    commerce?: {
      whatsapp_number?: string | null;
      contact?: unknown;
    } | null;
  } | null;
  store_config?: {
    contact?: {
      whatsapp_number?: string | null;
      phone_number?: string | null;
    } | null;
  } | null;
  contact_phone?: string | null;
}

/**
 * The single, canonical WhatsApp number for a storefront.
 *
 * Every WhatsApp CTA across the store resolves through this so a tenant sets
 * their number ONCE and it applies everywhere. The store builder's
 * `store_config_v2.commerce.whatsapp_number` (what the onboarding wizard and
 * the launch checklist write) wins; the V1 `store_config.contact` numbers
 * (Settings › Business) and then `contact_phone` are fallbacks for stores
 * that predate it. Pass a per-section `override` to point an individual
 * button at a different number. The first plausible number answers
 * (firstPlausiblePhone); `null` when none is — the caller must then not
 * render the CTA (never deep-link to a dead number).
 */
export function resolveTenantWhatsapp(
  tenant: unknown,
  override?: string | null,
): string | null {
  const t = (tenant ?? {}) as TenantContactShape;
  return firstPlausiblePhone(
    override,
    t.store_config_v2?.commerce?.whatsapp_number,
    t.store_config?.contact?.whatsapp_number,
    t.store_config?.contact?.phone_number,
    t.contact_phone,
  );
}

/**
 * The number that calls the buyer to confirm an order. The order tracker
 * writes it into `{contact}` and dials it, and the thank-you call card shows
 * it. It is the structured `commerce.contact.call_number` (the number the PDP
 * "who contacts you" line names) when that parses as an Iraqi mobile, else
 * the store's configured call number, else its WhatsApp number. The store
 * builder's "Order tracking messages" preview resolves through this too, so
 * the merchant sees exactly which lines survive on the storefront.
 */
export function resolveTrackerContact(tenant: unknown): string | null {
  const t = (tenant ?? {}) as TenantContactShape;
  const structured = parseStoreContact(t.store_config_v2?.commerce?.contact);
  if (structured) return structured.call_number;
  const phone = t.store_config?.contact?.phone_number;
  if (phone && isPlausiblePhone(phone)) return phone;
  return resolveTenantWhatsapp(tenant);
}

/**
 * Resolve a tenant's voice-call number: a per-section `override`, then the
 * explicit `contact_phone`, the V1 call and WhatsApp numbers, then the
 * builder's WhatsApp number. The first plausible one answers, as in
 * {@link resolveTenantWhatsapp}.
 */
export function resolveTenantPhone(
  tenant: unknown,
  override?: string | null,
): string | null {
  const t = (tenant ?? {}) as TenantContactShape;
  return firstPlausiblePhone(
    override,
    t.contact_phone,
    t.store_config?.contact?.phone_number,
    t.store_config?.contact?.whatsapp_number,
    t.store_config_v2?.commerce?.whatsapp_number,
  );
}

/**
 * Whether `phone` is one of the shop's own numbers: the one its owner signed
 * up with, or one the store shows its shoppers. An order placed with it is the
 * owner trying the store, not a sale. Compared as Iraqi mobiles, however each
 * was typed.
 */
export function isTenantOwnNumber(tenant: unknown, phone: string | null | undefined): boolean {
  const mobile = normalizeIraqiMobile(phone);
  if (!mobile) return false;
  const t = (tenant ?? {}) as TenantContactShape;
  return [
    t.contact_phone,
    t.store_config_v2?.commerce?.whatsapp_number,
    parseStoreContact(t.store_config_v2?.commerce?.contact)?.call_number,
    t.store_config?.contact?.whatsapp_number,
    t.store_config?.contact?.phone_number,
  ].some((own) => normalizeIraqiMobile(own) === mobile);
}

/**
 * Normalise a phone number to the international digits `wa.me` expects
 * (`0780 123 4567` → `9647801234567`), by the one rule the storefront uses
 * for every link to a shop's number (shared `internationalPhoneDigits`).
 */
export function whatsappDigits(phone: string): string {
  return internationalPhoneDigits(phone);
}

/** The store's chat with `message` already typed; null when the store has no number. */
export function whatsappLink(phone: string | null, message: string): string | null {
  return phone && `https://wa.me/${whatsappDigits(phone)}?text=${encodeURIComponent(message)}`;
}

/**
 * Returns a `https://wa.me/...` URL with a pre-filled order message.
 * Returns `null` when no usable phone number is provided (caller should
 * not render the button in that case).
 */
export function whatsappOrderLink(
  phone: string | null | undefined,
  product: WhatsappProductInfo,
  locale: LocaleCode,
): string | null {
  if (!isPlausiblePhone(phone)) return null;
  const digits = whatsappDigits(phone!);

  const template = pickTemplate(locale);
  // EC26: fold the chosen variant into the product name so the merchant sees
  // exactly which option was selected.
  const namePart = product.variant
    ? `${product.name} — ${product.variant}`
    : (product.name ?? "");
  const message = template
    .replace("{product_name}", namePart)
    .replace("{product_url}", product.url ?? "")
    .replace("{price}", formatPrice(product.price));

  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

/** The total line of a full-order message: the summary's «المجموع», and
 *  its «بدون التوصيل» mark while delivery is left out. */
const TOTAL_LABELS = {
  ar: { withDelivery: "المجموع", beforeDelivery: "المجموع بدون التوصيل" },
  en: { withDelivery: "Total", beforeDelivery: "Total before delivery" },
} as const;

/**
 * EC26: a `wa.me` link carrying the FULL order — every line (with variant +
 * quantity), an optional delivery block, and the total — so the merchant
 * receives the whole order instead of a bare "Hi" ping with zero context. Used
 * by the cart + checkout WhatsApp CTAs (one source of truth). Returns null when
 * no usable phone is configured.
 */
export function whatsappCartLink(
  phone: string | null | undefined,
  order: {
    items: WhatsappOrderItem[];
    customer?: WhatsappCustomerInfo;
    total?: WhatsappOrderTotal | null;
  },
  locale: LocaleCode,
): string | null {
  if (!isPlausiblePhone(phone)) return null;
  const ar = locale !== "en";
  const parts: string[] = [
    ar ? "هلا، أريد أكمل طلبي:" : "Hi! I'd like to complete my order:",
  ];
  for (const i of order.items) {
    const variant = i.variant ? ` — ${i.variant}` : "";
    parts.push(`• ${i.name}${variant} × ${i.quantity}`);
  }
  const total = order.total;
  if (total) {
    const label = TOTAL_LABELS[ar ? "ar" : "en"];
    parts.push(`${total.withDelivery ? label.withDelivery : label.beforeDelivery}: ${total.amount}`);
  }
  const c = order.customer;
  if (c && (c.name || c.phone || c.governorate || c.area || c.address)) {
    parts.push(ar ? "— معلومات التوصيل —" : "— Delivery —");
    if (c.name) parts.push(ar ? `الاسم: ${c.name}` : `Name: ${c.name}`);
    if (c.phone) parts.push(ar ? `الموبايل: ${c.phone}` : `Phone: ${c.phone}`);
    if (c.governorate)
      parts.push(ar ? `المحافظة: ${c.governorate}` : `Governorate: ${c.governorate}`);
    if (c.area) parts.push(ar ? `المنطقة: ${c.area}` : `Area: ${c.area}`);
    if (c.address) parts.push(ar ? `العنوان: ${c.address}` : `Address: ${c.address}`);
  }
  return `https://wa.me/${whatsappDigits(phone!)}?text=${encodeURIComponent(parts.join("\n"))}`;
}
