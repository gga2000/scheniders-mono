// The words of the cart's bill, the checkout summary and the thank-you
// recap, in both styles. Every entry carries ar, en and ku (guarded by
// _kurdish-coverage via _string-tables.ts), and «اطلب عبر واتساب» is the
// same words as the express page's WhatsApp tile (one name per action, F12).

import { resolveI18n } from "@scheniders/shared";
import type { LocaleCode, Range } from "@scheniders/shared";
import { formatPrice } from "./helpers/format";

export const CART_STRINGS = {
  subtotal: { en: "Subtotal", ar: "المجموع الفرعي", ku: "کۆی لاوەکی" },
  delivery: { en: "Delivery", ar: "التوصيل", ku: "گەیاندن" },
  deliveryFree: { en: "Free", ar: "مجاني", ku: "بەخۆڕایی" },
  discount: { en: "Discount", ar: "الخصم", ku: "داشکاندن" },
  /** The shop's offer that the cart met ("10% off from 50,000"). */
  credit: { en: "Your credit", ar: "رصيدك من المتجر", ku: "باڵانسەکەت" },
  offerDiscount: { en: "Offer", ar: "خصم العرض", ku: "داشکاندنی ئۆفەر" },
  /** The express receipt's words for the same two rows (pdp_express/strings). */
  friendCode: { en: "Friend's code", ar: "خصم رمز صديقك", ku: "داشکاندنی کۆدی هاوڕێ" },
  yourPoints: { en: "Your points", ar: "خصم نقاطك", ku: "داشکاندنی خاڵەکانت" },
  total: { en: "Total", ar: "المجموع", ku: "کۆی گشتی" },
  /** Under the delivery row while it shows the governorates' range. */
  deliveryVaries: { en: "Varies by governorate", ar: "يختلف حسب المحافظة", ku: "بەپێی پارێزگا دەگۆڕێت" },
  /** Beside the total while the delivery is not counted in it: the order
   *  form's words (pdp_direct_order). */
  totalBeforeDelivery: { en: "before delivery", ar: "بدون التوصيل", ku: "بەبێ گەیاندن" },
  /** The merchant's configured delivery window. */
  deliveryWithin: { en: "Delivery in {hours}", ar: "التوصيل خلال {hours}", ku: "گەیاندن لە ماوەی {hours}" },
  /** A checkout summary line's quantity. */
  lineQuantity: { en: "Qty {count}", ar: "الكمية {count}", ku: "بڕ {count}" },
  emptyCart: { en: "Your cart is empty.", ar: "ماكو شي بسلتك.", ku: "سەبەتەکە بەتاڵە." },
  /** The way out of an empty cart or checkout: back to the catalogue. */
  browseProducts: { en: "Browse products", ar: "شوف المنتجات", ku: "بەرهەمەکان ببینە" },
  orderOnWhatsapp: { en: "Order on WhatsApp", ar: "اطلب عبر واتساب", ku: "لە ڕێگەی واتسئاپەوە داوا بکە" },
  /** What the shopper's code took off, a row of its own. */
  codeDiscount: { en: "Code discount", ar: "خصم الكود", ku: "داشکاندنی کۆد" },
  promoLabel: { en: "Have a promo code?", ar: "عندك كود خصم؟", ku: "کۆدی داشکاندنت هەیە؟" },
  /** The default style's code box says it shorter. */
  promoCode: { en: "Promo code", ar: "كود الخصم", ku: "کۆدی داشکاندن" },
  promoPlaceholder: { en: "Enter code", ar: "اكتب الكود", ku: "کۆدەکە بنووسە" },
  promoApply: { en: "Apply", ar: "طبّق", ku: "جێبەجێکردن" },
  promoApplyPlain: { en: "Apply", ar: "تطبيق", ku: "جێبەجێکردن" },
  promoInvalid: { en: "Code not valid", ar: "الكود مو صحيح", ku: "کۆدەکە دروست نییە" },
  promoApplied: { en: "Code applied", ar: "انطبق الكود", ku: "کۆدەکە جێبەجێکرا" },
  /** A code that is on while the basket is still too small for it. */
  promoFrom: { en: "Works from {amount}", ar: "يشتغل من {amount} وفوق", ku: "لە {amount} بەرەوژوور کار دەکات" },
  promoRemove: { en: "Remove", ar: "شيل", ku: "لابردن" },
  /** Under the default style's order button. */
  payCourier: {
    en: "You pay the courier in cash, nothing upfront.",
    ar: "تدفع نقداً للمندوب، وما تدفع شي قبلها.",
    ku: "بە کاش پارە بە گەیەنەر دەدەیت، پێشوەختە هیچ نادەیت.",
  },
  /** Between the order button and WhatsApp. */
  or: { en: "Or", ar: "أو", ku: "یان" },
  /** Under a gift the cart has earned: the checkout adds it by itself. */
  giftComesWith: { en: "Comes with your order", ar: "تجي ويا طلبك", ku: "لەگەڵ داواکارییەکەت دێت" },
} as const;

export type CartStringKey = keyof typeof CART_STRINGS;

/** One chrome string, with `{name}` tokens filled. */
export function cs(
  key: CartStringKey,
  locale: LocaleCode,
  vars?: Record<string, string | number>,
): string {
  let out = resolveI18n(CART_STRINGS[key], locale);
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      out = out.split(`{${k}}`).join(String(v));
    }
  }
  return out;
}

/** The delivery row before a governorate is picked, when the governorates
 *  pay differently for this basket (quoteDelivery). */
export function deliveryRangeText(range: Range, locale: LocaleCode): string {
  return `${formatPrice(range.min, locale)} – ${formatPrice(range.max, locale)}`;
}
