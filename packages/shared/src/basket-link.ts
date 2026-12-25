// =====================================================================
// A basket the shop's team fills and sends the customer as a link
// =====================================================================
// «دزها سلة للزبون» in the New order window saves a basket (table
// basket_links) and opens the customer's chat with its link,
// <store>/b/<code>. The merchant app writes the basket, the store shows it and
// makes the order; both read its shape and its rules from here.
//
// The basket is checked again every time it is opened and once more when it
// is ordered (checkBasket): a line sent at the shop's price follows today's
// price, a price the team typed by hand stays; a line that had stock when it
// was sent and has none now is sold out and left out of the total.
//
// One basket makes at most one order: every order made from it carries the
// key basketOrderKey(id), whoever makes it.
// =====================================================================

import { z } from "zod";
import type { LocaleCode } from "./types/store-config-v2";
import { hashToBucket } from "./types/store-config-v2-resolver";
import { isPrepaid } from "./order-money";
import { formatIqdNumber } from "./utils";

/** How long a link works from the last time it was sent. */
export const BASKET_LINK_DAYS = 3;

/** No 0/o, 1/l/i: the customer may have to read it out. */
const CODE_LETTERS = "23456789abcdefghjkmnpqrstuvwxyz";
const CODE_LENGTH = 10;
export const basketCodeSchema = z.string().regex(/^[2-9a-hjkmnp-z]{10}$/);

/** A new link's secret, every letter equally likely. */
export function makeBasketCode(): string {
  const even = 256 - (256 % CODE_LETTERS.length);
  let code = "";
  while (code.length < CODE_LENGTH) {
    for (const byte of crypto.getRandomValues(new Uint8Array(CODE_LENGTH))) {
      if (byte < even && code.length < CODE_LENGTH) code += CODE_LETTERS[byte % CODE_LETTERS.length];
    }
  }
  return code;
}

/** The page's path under the store's address. */
export const basketLinkPath = (code: string) => `/b/${code}`;
/** The link preview's picture. Its address changes with the basket (basketMark), because WhatsApp and the CDN keep what they fetched. */
export const basketPicturePath = (code: string, mark: string) => `/share-picture/basket/${code}/${mark}`;

const ORDER_KEY = "basket:";
/** The idempotency key of every order made from this basket. */
export const basketOrderKey = (basketId: string) => `${ORDER_KEY}${basketId}`;
/** The basket an order key belongs to; null for any other key. */
export function basketIdOfKey(key: string): string | null {
  const id = key.startsWith(ORDER_KEY) ? key.slice(ORDER_KEY.length) : "";
  return z.uuid().safeParse(id).success ? id : null;
}

const iqd = z.number().finite().min(0).max(1_000_000_000);
const text = (max: number) => z.string().trim().max(max).transform((s) => s || null).nullable();

const basketLineSchema = z.object({
  // guid, not uuid: a demo shop's made-up product ids carry no version digits.
  product_id: z.guid(),
  variant_id: z.guid().nullable(),
  /** As the order's line names them: the shop's short name, the size or colour. */
  name: z.string().trim().min(1).max(300),
  variant_name: text(200),
  /** One piece, or one step of a product sold by weight. */
  price: iqd,
  quantity: z.number().int().min(1).max(100_000),
  /** Sent at the shop's own price, so it follows it; false for a price typed by hand. */
  follows_price: z.boolean(),
  /** There was enough of it when it was sent, so running out since is told. */
  tracks_stock: z.boolean(),
  open_box: z.boolean(),
  note: text(500),
  unit: text(10),
  unit_step: z.number().positive().nullable(),
  image_url: text(2000),
  tag_color: text(50),
});
export type BasketLine = z.infer<typeof basketLineSchema>;

/** The order the basket becomes, less what the customer adds on the page. */
const basketOrderSchema = z.object({
  customer_name: text(200),
  phone: text(20),
  secondary_phone: text(20),
  /** OMS code (BGD) and the address, when the team already typed them. */
  governorate_code: text(10),
  address_details: text(2000),
  notes: text(4000),
  internal_notes: text(4000),
  source: z.string().max(40),
  payment_status: z.enum(["cod", "prepaid", "partial"]),
  delivery_slot: text(20),
  is_gift: z.boolean(),
  prime_district: z.object({ id: z.number().int(), name: z.string(), state: z.string() }).nullable(),
  /** The delivery day the team picked ahead (YYYY-MM-DD). */
  scheduled_date: z.iso.date().nullable(),
  /** The house shop's «Test» fill: the order it becomes is a test too. */
  is_test: z.boolean(),
});

export const basketSchema = z.object({
  v: z.literal(1),
  lines: z.array(basketLineSchema).min(1).max(100),
  discount: iqd,
  /** The most that comes off for the sorry credit on the team's number; 0 when they left it for another time. */
  credit: iqd,
  delivery_fee: iqd,
  order: basketOrderSchema,
});
export type Basket = z.infer<typeof basketSchema>;

/** products and product_variants as they are now; numbers may come as text. */
interface StockNow {
  price: number | string | null;
  image_url: string | null;
  stock_quantity: number | null;
  reserved_quantity: number | null;
  open_box_quantity: number | null;
}
export interface BasketProduct extends StockNow {
  id: string;
  name: string;
  /** The name shoppers read, when the shop gave one. */
  display_name: string | null;
  is_archived: boolean | null;
}
export interface BasketVariant extends StockNow {
  id: string;
  product_id: string;
  name: string | null;
  is_enabled: boolean | null;
}

export interface CheckedLine {
  line: BasketLine;
  /** ready · fewer (not enough left for all of it) · gone (sold out or no longer sold). */
  state: "ready" | "fewer" | "gone";
  /** What the customer reads: the name the store shows, not the team's short one. */
  title: string;
  image: string | null;
  price: number;
  /** What the order takes; 0 when gone. */
  quantity: number;
}

export interface CheckedBasket {
  lines: CheckedLine[];
  /** The goods before the discount. */
  goods: number;
  discount: number;
  /** The customer's sorry credit, after the discount. */
  credit: number;
  delivery: number;
  /** What the order comes to; 0 when nothing is left. */
  total: number;
  /** The customer paid already: nobody asks them for the total. */
  paid: boolean;
}

/** The basket at today's prices and stock. `waiting` is the credit on the team's number now: another order may have used it since. */
export function checkBasket(basket: Basket, products: readonly BasketProduct[], variants: readonly BasketVariant[], waiting: number = basket.credit): CheckedBasket {
  const productById = new Map(products.map((p) => [p.id, p]));
  const variantById = new Map(variants.map((v) => [v.id, v]));
  // Two lines of one product (one with a note) share what is left of it.
  const left = new Map<string, number>();

  const lines = basket.lines.map((line): CheckedLine => {
    const product = productById.get(line.product_id);
    const variant = line.variant_id ? variantById.get(line.variant_id) : undefined;
    const sold = product && !product.is_archived && (!line.variant_id || (variant?.product_id === product.id && variant.is_enabled !== false));
    const shown = { line, title: product?.display_name?.trim() || product?.name || line.name, image: variant?.image_url || product?.image_url || line.image_url };
    if (!sold) return { ...shown, state: "gone", price: line.price, quantity: 0 };

    const now: StockNow = variant ?? product;
    const price = line.follows_price ? Number(variant?.price ?? product.price ?? line.price) : line.price;
    if (!line.tracks_stock) return { ...shown, state: "ready", price, quantity: line.quantity };

    const key = `${variant?.id ?? product.id}:${line.open_box}`;
    const free = left.get(key) ?? (line.open_box ? (now.open_box_quantity ?? 0) : (now.stock_quantity ?? 0) - (now.reserved_quantity ?? 0));
    const quantity = Math.max(0, Math.min(line.quantity, free));
    left.set(key, free - quantity);
    return { ...shown, state: quantity === 0 ? "gone" : quantity < line.quantity ? "fewer" : "ready", price, quantity };
  });

  const goods = lines.reduce((sum, l) => sum + l.price * l.quantity, 0);
  const discount = Math.min(basket.discount, goods);
  // Credit is counted in whole dinars.
  const credit = Math.min(basket.credit, waiting, Math.floor(goods - discount));
  const delivery = lines.some((l) => l.quantity > 0) ? basket.delivery_fee : 0;
  return { lines, goods, discount, credit, delivery, total: Math.round(goods - discount - credit + delivery), paid: isPrepaid(basket.order.payment_status) };
}

/** A short mark of what the customer is shown: another one as soon as a product, a price or what is left changes. */
export function basketMark({ lines, discount, credit, delivery, paid }: CheckedBasket): string {
  const shown = lines.map((l) => [l.line.product_id, l.line.variant_id, l.title, l.image, l.price, l.quantity]);
  return hashToBucket(JSON.stringify([shown, discount, credit, delivery, paid]), 0x7fffffff).toString(36);
}

/** The order's lines, in the shape orders.items keeps. */
export function basketOrderItems(checked: CheckedBasket) {
  return checked.lines
    .filter((l) => l.quantity > 0)
    .map(({ line, price, quantity, image }) => ({
      product_id: line.product_id,
      variant_id: line.variant_id,
      name: line.name,
      variant_name: line.variant_name,
      price,
      quantity,
      ...(image ? { image_url: image } : {}),
      ...(line.tag_color ? { tag_color: line.tag_color } : {}),
      ...(line.open_box ? { is_open_box: true } : {}),
      ...(line.note ? { note: line.note } : {}),
      ...(line.unit && line.unit_step ? { unit: line.unit, unit_step: line.unit_step } : {}),
    }));
}

const LISTS: Record<LocaleCode, { comma: string; and: string; more: (n: number) => string }> = {
  ar: { comma: "، ", and: " و", more: (n) => ` و${n} غيرها` },
  ku: { comma: "، ", and: " و ", more: (n) => ` و ${n}ی تر` },
  en: { comma: ", ", and: " and ", more: (n) => ` and ${n} more` },
};

/** «انفوي بلو وخير فيوجن»: a few products by name, the rest counted. */
export function namesLine(names: readonly string[], locale: LocaleCode, shown = 3): string {
  const words = LISTS[locale];
  if (names.length > shown) return names.slice(0, shown - 1).join(words.comma) + words.more(names.length - shown + 1);
  const last = names.at(-1) ?? "";
  if (names.length < 2) return last;
  // «و» joins an Arabic word and stands apart from a Latin one.
  const and = locale === "ar" && !/^[\u0600-\u06ff]/.test(last) ? `${words.and} ` : words.and;
  return names.slice(0, -1).join(words.comma) + and + last;
}

const PREVIEW: Record<LocaleCode, { ready: string; iqd: string; free: string; paid: string }> = {
  ar: { ready: "سلتك جاهزة", iqd: "د.ع", free: "التوصيل مجاني", paid: "مدفوعة" },
  ku: { ready: "سەبەتەکەت ئامادەیە", iqd: "د.ع", free: "گەیاندن بەخۆڕاییە", paid: "پارەکەی دراوە" },
  en: { ready: "Your basket is ready", iqd: "IQD", free: "free delivery", paid: "already paid" },
};

/**
 * What the chat writes under the picture: «سلتك جاهزة: 66,500 د.ع» and
 * «انفوي بلو وخير فيوجن، التوصيل مجاني». A basket already paid for names no
 * amount: there is nothing left to pay.
 */
export function basketPreview({ lines, delivery, total, paid }: CheckedBasket, locale: LocaleCode): { title: string; line: string } {
  const words = PREVIEW[locale];
  const names = namesLine(lines.filter((l) => l.quantity > 0).map((l) => l.title), locale);
  const told = paid ? words.paid : delivery === 0 ? words.free : "";
  return {
    title: paid ? words.ready : `${words.ready}: ${formatIqdNumber(total)} ${words.iqd}`,
    line: [names, told].filter(Boolean).join(LISTS[locale].comma),
  };
}

/** The team's own words around the link, in the store's language: written to the customer, never shown as the app's. */
const MESSAGES: Record<LocaleCode, { ready: string; waiting: string; write: string; look: string }> = {
  ar: {
    ready: "تدلل، هاي سلتك جاهزة.",
    waiting: "سلتك بعدها بانتظارك.",
    write: "اكتب عنوانك واطلبها بضغطة:",
    look: "شوفها واطلبها بضغطة:",
  },
  ku: {
    ready: "فەرموو، سەبەتەکەت ئامادەیە.",
    waiting: "سەبەتەکەت هێشتا چاوەڕێتە.",
    write: "ناونیشانەکەت بنووسە و بە یەک کرتە داوای بکە:",
    look: "سەیری بکە و بە یەک کرتە داوای بکە:",
  },
  en: {
    ready: "Here you go, your basket is ready.",
    waiting: "Your basket is still waiting for you.",
    write: "Write your address and order it with one tap:",
    look: "Have a look and order it with one tap:",
  },
};

/** The message the chat opens with: the basket's first send, or a reminder. The link stands on a line of its own. */
export function basketMessage(kind: "ready" | "waiting", basket: Basket, url: string, locale: LocaleCode): string {
  const words = MESSAGES[locale];
  const { governorate_code, address_details } = basket.order;
  return `${words[kind]} ${governorate_code && address_details ? words.look : words.write}\n${url}`;
}
