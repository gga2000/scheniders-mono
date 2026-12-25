// =====================================================================
// Section — checkout_form
// =====================================================================
// Cash-on-delivery checkout:
//   • Cart › Details › Confirm step indicator
//   • "we'll contact you to confirm" reassurance callout (copy is a prop
//     — no hardcoded minutes the merchant can't keep)
//   • delivery-details form (name, +964 phone, governorate, area, address,
//     notes) with autocomplete + Iraqi-mobile validation
//   • COD payment block — the only method a COD store has; no "coming
//     soon" placeholders
//   • trust pills (returns window read from the tenant's commerce config)
//   • totaled primary CTA + cash-on-delivery fine print
//   • "Place order via WhatsApp instead" alternative
// Submits to `/api/checkout/orders`. Every fill/border/radius/shadow is a
// `--bk-*` token so any brand kit renders it as its own.
// =====================================================================
// Client half of `checkout_form` — the component (hooks / browser APIs). The
// schema, defaults and registry entry live in `./checkout_form.tsx` so the
// definition is server-safe; only this module ships to the browser.
// =====================================================================

"use client";

import { codeOfferOn, liveOffersOf, offerBasket, offerDiscount, offersChanged, offersShown } from "./helpers/offer-basket";
import { useEffect, useId, useRef, useState } from "react";
import {
  resolveI18n,
  IRAQ_GOVERNORATES,
  governorateLabel,
  computeDiscount,
  computeBundleDiscounts,
  computePointsRedemption,
  pixelContentsFromItems,
  isValidIraqiMobile,
  isPlausiblePhone,
  normalizeIraqiMobile,
  computePointsEarned,
  formatPoints,
  computeReferralDiscount,
  normalizeReferralCode,
  stackDiscounts,
  quoteDelivery,
  resolveGovernorate,
} from "@scheniders/shared";
import { doorCheckSlot, shownLabel } from "@scheniders/shared/service-promises";
import { trackPixel, handOffPurchase } from "./helpers/pixels";
import { ORDER_ENDPOINT, postOrderWithResubmit, readPlacedOrder, warmOrderRoute } from "./helpers/submit-order";
import {
  orderFieldMessage,
  orderKeyFor,
  readOrderRefusal,
  refusalMessage,
  useAgreedTotal,
  type CheckoutIssue,
  type OrderKey,
} from "./helpers/order-submission";
import { NOTES_MAX_LENGTH } from "./helpers/order-notes";
import { EARLY_FORM } from "./helpers/early-form";
import { useEarlyFormInput } from "./helpers/use-early-form-input";
import {
  clearCheckoutDraft,
  mergeCheckoutDraft,
  readCheckoutDraft,
  writeCheckoutDraft,
} from "./helpers/checkout-draft";
import { captureReferral, clearCapturedReferral } from "./helpers/referral-capture";
import {
  clearCustomerMemory,
  prefillFromMemory,
  readCustomerMemory,
  writeCustomerMemory,
} from "./helpers/customer-memory";
import type { StoreConfigV2, LocaleCode } from "@scheniders/shared";
import { OrderBar } from "./checkout_form/order-bar.client";
import { RoadNotice } from "./helpers/road-notice";
import { CenteredSectionHeader, ChunkyButton, MaterialIcon, WhatsAppButton } from "./helpers/primitives";
import { ChapterHeading } from "./helpers/chapter-heading";
import { DeliveryChips, useDeliveryOptions, useOpenDeliveryChoice } from "./helpers/delivery-chips.client";
import { readingRowClass, readingTextClass, readsRtl } from "./helpers/reading";
import {
  PriceParts,
  SOFT_CARD,
  SOFT_FIELD,
  SOFT_LABEL,
  SOFT_PRIMARY,
  SoftPrimaryBody,
  SoftWhatsappLink,
  dressAs,
} from "./helpers/soft-commerce";
import { FIELD_BORDER, cn } from "./helpers/utils";
import { cs } from "./cart_checkout.strings";
import { useCart, useCartHydrated } from "./helpers/cart-store";
import { EMPTY_RECEIPT, useCheckoutReceipt } from "./helpers/checkout-receipt";
import { inEditorPreview } from "./helpers/editor-preview";
import { showField } from "./helpers/show-field";
import { EmptyCartState } from "./helpers/empty-cart";
import { Poster } from "./helpers/fit";
import { useStoreBase } from "./helpers/store-context";
import { whatsappCartLink } from "./helpers/whatsapp";
import { useLoyaltyBalance } from "./helpers/loyalty-balance";
import { SorryCreditLine } from "./helpers/sorry-credit-line";
import { useSorryCredit } from "./helpers/use-sorry-credit";
import { formatPrice } from "./helpers/format";
import { returnWindowLabel } from "./helpers/promise-settings";
import type { ClientSectionContext } from "./_types";
import { withCurrentCheckoutCopy } from "./checkout_form.copy";
import type { Props } from "./checkout_form";

/** Chrome strings. Every entry carries Sorani — _kurdish-coverage.test.ts fails the build otherwise. */
const STRINGS = {
  stepCart: { en: "Cart", ar: "السلة", ku: "سەبەتە" },
  stepDetails: { en: "Details", ar: "التفاصيل", ku: "زانیارییەکان" },
  stepConfirm: { en: "Confirm", ar: "التأكيد", ku: "پشتڕاستکردنەوە" },
  deliveryDetails: { en: "Delivery details", ar: "تفاصيل التوصيل", ku: "زانیاری گەیاندن" },
  fullName: { en: "Full name", ar: "الاسم الكامل", ku: "ناوی تەواو" },
  phone: { en: "Phone number", ar: "رقم الموبايل", ku: "ژمارەی مۆبایل" },
  required: { en: "This field is required.", ar: "لازم تعبّي هاي الخانة.", ku: "ئەم خانەیە پێویستە." },
  phoneInvalid: {
    en: "Enter a valid Iraqi mobile number, e.g. 0770 123 4567.",
    // The example number sits in an LTR isolate, or the Arabic line shows it as «4567 123 0770».
    ar: "اكتب رقم موبايل عراقي صحيح، مثل: \u20660770 123 4567\u2069.",
    ku: "ژمارەیەکی مۆبایلی عێراقی دروست بنووسە، نموونە: \u20660770 123 4567\u2069.",
  },
  welcomeBack: { en: "Welcome back — we filled in your details from your last order.", ar: "رجعتلنا؟ عبّينا معلوماتك من آخر طلب.", ku: "بەخێربێیتەوە — زانیارییەکانت لە داواکاری پێشووت پڕکردەوە." },
  notYou: { en: "Not you? Clear", ar: "مو انت؟ امسح", ku: "تۆ نیت؟ بیسڕەوە" },
  email: { en: "Email", ar: "البريد الإلكتروني", ku: "ئیمەیڵ" },
  governorate: { en: "Governorate", ar: "المحافظة", ku: "پارێزگا" },
  governoratePlaceholder: { en: "Choose a governorate", ar: "اختار المحافظة", ku: "پارێزگا هەڵبژێرە" },
  /** The same, where the field's own name stands right over it. */
  choose: { en: "Choose", ar: "اختار", ku: "هەڵبژێرە" },
  area: { en: "Area / District", ar: "المنطقة", ku: "ناوچە / گەڕەک" },
  address: { en: "Full address", ar: "العنوان بالتفصيل", ku: "ناونیشانی تەواو" },
  addressPlaceholder: {
    en: "Street, sector, house number…",
    ar: "الشارع، المحلة، رقم الدار…",
    ku: "شەقام، گەڕەک، ژمارەی خانوو…",
  },
  notes: { en: "Delivery notes", ar: "ملاحظات", ku: "تێبینی گەیاندن" },
  deliveryWhen: { en: "Delivery time", ar: "وقت التوصيل", ku: "کاتی گەیاندن" },
  errDeliveryWhen: {
    en: "Choose when you want it delivered.",
    ar: "اختار وقت التوصيل.",
    ku: "کاتی گەیاندن هەڵبژێرە.",
  },
  optional: { en: "(optional)", ar: "(اختياري)", ku: "(ئارەزوومەندانە)" },
  paymentMethod: { en: "Payment method", ar: "طريقة الدفع", ku: "شێوازی پارەدان" },
  cod: { en: "Cash on delivery", ar: "الدفع عند الاستلام", ku: "پارەدان لە کاتی وەرگرتن" },
  /** Same words as the express form's balance line. */
  youHavePoints: { en: "You have {points}", ar: "عندك {points}", ku: "{points}ت هەیە" },
  pointsToUse: { en: "Points to use", ar: "شكد نقطة تستعمل", ku: "چەند خاڵ بەکاردەهێنیت" },
  useAll: { en: "Use all", ar: "استعمل الكل", ku: "هەمووی بەکاربهێنە" },
  earnOnDelivery: { en: "Earn {points} when it is delivered", ar: "تكسب {points} لما يوصلك الطلب", ku: "{points} بەدەست دەهێنیت کاتێک داواکارییەکەت دەگاتە دەستت" },
  pointsOrderLabel: { en: "Have points? Enter a previous order number", ar: "عندك نقاط؟ اكتب رقم طلب سابق", ku: "خاڵت هەیە؟ ژمارەی داواکارییەکی پێشووت بنووسە" },
  pointsOrderPlaceholder: { en: "Order number", ar: "رقم الطلب", ku: "ژمارەی داواکاری" },
  referralLabel: { en: "Friend's code (optional)", ar: "رمز صديق (اختياري)", ku: "کۆدی هاوڕێ (ئارەزوومەندانە)" },
  referralPlaceholder: { en: "e.g. AB3K7M", ar: "مثل: AB3K7M", ku: "نموونە: AB3K7M" },
  referralOff: { en: "{amount} off with your friend's code", ar: "خصم {amount} برمز صديقك", ku: "{amount} داشکاندن بە کۆدی هاوڕێکەت" },
  referralUnknown: { en: "We don't recognise that code.", ar: "ما نعرف هذا الرمز.", ku: "ئەم کۆدە ناناسین." },
  referralIneligible: { en: "This code can't be used with this number.", ar: "هذا الرمز ما ينفع مع هذا الرقم.", ku: "ئەم کۆدە لەگەڵ ئەم ژمارەیەدا کار ناکات." },
  enterPoints: { en: "Enter points to redeem", ar: "اكتب عدد النقاط", ku: "ژمارەی خاڵەکان بنووسە" },
  placeOrder: { en: "Place order", ar: "أكّد الطلب", ku: "داواکاری پشتڕاست بکەرەوە" },
  /** The bottom bar has half the width: Sorani's full label does not fit it. */
  placeOrderShort: { en: "Place order", ar: "أكّد الطلب", ku: "پشتڕاستی بکەرەوە" },
  placingOrder: { en: "Placing your order…", ar: "دا نأكد طلبك…", ku: "داواکارییەکەت پشتڕاست دەکرێتەوە…" },
  finePrint: {
    en: "By placing this order, you agree to pay cash on delivery. No hidden fees.",
    ar: "لما تأكد الطلب، توافق تدفع نقداً للمندوب. ماكو رسوم مخفية.",
    ku: "بە پشتڕاستکردنەوەی ئەم داواکارییە، ڕازی دەبیت لە کاتی وەرگرتن بە نەقد پارە بدەیت. هیچ کرێیەکی شاراوە نییە.",
  },
  or: { en: "Or", ar: "أو", ku: "یان" },
  whatsappInstead: {
    en: "Place order via WhatsApp instead",
    ar: "كمّل الطلب على واتساب",
    ku: "لە جیاتی ئەوە داواکاری لە ڕێگەی واتسئاپ بکە",
  },
  orderReceived: { en: "Order received!", ar: "طلبك وصلنا!", ku: "داواکارییەکەت گەیشت!" },
  /** The server's soft duplicate guard answered with an existing order. */
  alreadyOrdered: {
    en: "We already have your order — no need to order it again.",
    ar: "طلبك واصلنا، لا تطلبه مرة ثانية",
    ku: "داواکارییەکەت گەیشتووە، دووبارە داوای مەکەرەوە.",
  },
  errGeneric: {
    en: "We couldn't place your order. Try again.",
    ar: "ما كدرنا نكمّل طلبك. جرّب مرة ثانية.",
    ku: "هەڵەیەک ڕوویدا. تکایە دووبارە هەوڵ بدەرەوە.",
  },
  errNetwork: {
    en: "We couldn't connect. Check your internet and try again.",
    ar: "ما كدرنا نتصل. تأكد من الإنترنت وجرّب مرة ثانية.",
    ku: "نەتوانرا پەیوەندی بە ڕاژەکار بکرێت — ئینتەرنێتەکەت بپشکنە و دووبارە هەوڵ بدەرەوە.",
  },
  errReview: {
    en: "Your cart was updated. Review it and confirm again.",
    ar: "تحدّثت سلتك. راجعها وأكّد الطلب مرة ثانية.",
    ku: "سەبەتەکەت نوێکرایەوە. تکایە پێداچوونەوەی بۆ بکە و دووبارە پشتڕاستی بکەرەوە.",
  },
  /** The store's database refused the applied discount code (once per phone,
   *  or its total cap is reached): the form takes the code off the cart, so
   *  the next tap places the order at full price. */
  errOffersChanged: {
    en: "That offer is over, so the price is back to normal. Check the total and confirm again.",
    ar: "العرض خلص ورجع السعر العادي. راجع المجموع وأكّد الطلب.",
    ku: "ئۆفەرەکە تەواو بوو و نرخەکە گەڕایەوە ئاسایی. کۆی گشتی ببینە و دووبارە پشتڕاستی بکەرەوە.",
  },
  errCouponUsedByPhone: {
    en: "This discount code was already used with this phone number, so we removed it from your cart. Confirm again to place the order without the discount.",
    ar: "هذا الكود انستعمل قبل بهذا الرقم، وشلناه من سلتك. أكّد الطلب مرة ثانية حتى يكمل بدون خصم.",
    ku: "ئەم کۆدی داشکاندنە پێشتر بەم ژمارەیە بەکارهاتووە، بۆیە لە سەبەتەکەت لامانبرد. دووبارە پشتڕاستی بکەرەوە بۆ تەواوکردنی داواکارییەکە بەبێ داشکاندن.",
  },
  errCouponUsedUp: {
    en: "This discount code has no uses left, so we removed it from your cart. Confirm again to place the order without the discount.",
    ar: "خلصت مرات استعمال هذا الكود، وشلناه من سلتك. أكّد الطلب مرة ثانية حتى يكمل بدون خصم.",
    ku: "ئەم کۆدی داشکاندنە هیچ جارێکی بەکارهێنانی نەماوە، بۆیە لە سەبەتەکەت لامانبرد. دووبارە پشتڕاستی بکەرەوە بۆ تەواوکردنی داواکارییەکە بەبێ داشکاندن.",
  },
  /** The points could not pay for the discount any more (spent on another
   *  order): they come off, the total above is the new one. */
  errPointsChanged: {
    en: "Your points changed and no longer cover this discount, so we took it off. Check the new total and confirm again.",
    ar: "نقاطك تغيّرت وما تكفي للخصم، فانشال الخصم. راجع المجموع الجديد وأكّد الطلب مرة ثانية.",
    ku: "خاڵەکانت گۆڕان و بەشی ئەم داشکاندنە ناکەن، بۆیە لامانبرد. کۆی نوێ ببینە و دووبارە پشتڕاستی بکەرەوە.",
  },
  /** errReview for a store that names its submit (`submit_label_i18n`):
   *  the message quotes the button the shopper will tap again. */
  errReviewAction: {
    en: "Your cart was updated. Review it and tap “{action}” again.",
    ar: "تحدّثت سلتك. راجعها واضغط «{action}» مرة ثانية.",
    ku: "سەبەتەکەت نوێکرایەوە. پێیدا بچۆرەوە و دووبارە «{action}» دابگرە.",
  },
} as const;

/** One human sentence per server issue, using the cart's own line names
 *  (the server only echoes ids) and the old → new price where it moved. */
function describeIssue(
  issue: CheckoutIssue,
  line:
    | { name: string; variant_name: string | null; price: number }
    | undefined,
  locale: LocaleCode,
): string {
  const en = locale === "en";
  const name = line
    ? line.variant_name
      ? `${line.name} (${line.variant_name})`
      : line.name
    : en
      ? "An item"
      : "أحد المنتجات";
  if (issue.reason === "price_changed" && typeof issue.new_price === "number") {
    const from = line ? formatPrice(line.price, locale) : null;
    const to = formatPrice(issue.new_price, locale);
    return en
      ? `${name}: price changed${from ? ` from ${from}` : ""} to ${to}.`
      : `${name}: تغيّر السعر${from ? ` من ${from}` : ""} إلى ${to}.`;
  }
  if (issue.reason === "invalid_quantity") {
    return en
      ? `${name}: that quantity isn't available — it was removed from your cart.`
      : `${name}: هاي الكمية مو متوفرة، شلناه من السلة.`;
  }
  return en
    ? `${name} is no longer available — it was removed from your cart.`
    : `${name} ما بقى متوفر، شلناه من السلة.`;
}

const INK_BORDER =
  "var(--bk-border-thickness, 3px) solid var(--bk-ink, #1a1a1a)";
const ACCENT_TINT =
  "color-mix(in srgb, var(--bk-accent, #ffd84a) 16%, transparent)";

export function CheckoutFormRender({
  props,
  ctx,
}: {
  props: Props;
  ctx: ClientSectionContext;
}) {
  const locale: LocaleCode = ctx.runtime.locale;
  const t = locale !== "en";
  const s = (key: keyof typeof STRINGS) => resolveI18n(STRINGS[key], locale);
  // style "soft" (slice 1h): the express form's voice. Every switch below
  // keeps today's value when it is off, so the default markup is unchanged.
  const soft = props.style === "soft";
  /** A look lays the page out (looks/order-pages). */
  const dressed = soft && props.look_id !== undefined;
  const rtl = readsRtl(locale);
  // One name for the order action (F12): the merchant's label when set.
  const namedSubmit = resolveI18n(props.submit_label_i18n, locale);
  const submitLabel = namedSubmit || s("placeOrder");
  const cartItems = useCart((st) => st.items);
  const cartLoaded = useCartHydrated();
  // The cart empties with the order; the page keeps showing what was ordered
  // until the thank-you page opens (helpers/checkout-receipt).
  const placed = useCheckoutReceipt((st) => st.placed);
  const items = placed ?? cartItems;
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const clearCart = useCart((st) => st.clearCart);
  const removeItem = useCart((st) => st.removeItem);
  const updatePrice = useCart((st) => st.updatePrice);
  const setGovernorate = useCart((st) => st.setGovernorate);
  // The store's delivery schedule (Menu stores): when it has open choices
  // the order needs one, and it is sent for the server to check again.
  const deliveryOptions = useDeliveryOptions(ctx.tenant.store_config_v2?.commerce?.delivery_schedule);
  const deliveryPick = useOpenDeliveryChoice(ctx.tenant.id, deliveryOptions);
  const needsDelivery = deliveryOptions !== null && deliveryOptions.length > 0;
  const [deliveryMissing, setDeliveryMissing] = useState(false);
  const deliveryHeadingId = useId();
  const storedCoupon = useCart((st) => st.coupon);
  // While the offer the shopper's own code opens is on, an older typed code
  // steps aside: the two never add up, and the checkout holds the same rule.
  const coupon = codeOfferOn(ctx.tenant) ? null : storedCoupon;
  const couponCode = coupon?.code ?? null;
  const setCoupon = useCart((st) => st.setCoupon);
  const base = useStoreBase();
  const phoneErrorId = useId();
  const missingIdBase = useId();
  const submitErrorId = useId();
  const formId = useId();
  const [status, setStatus] = useState<"idle" | "submitting" | "ok" | "duplicate" | "error">(
    "idle",
  );
  const submitting = status === "submitting" || placed !== null;
  // EC24: specific, actionable error lines (which items changed and how)
  // instead of a generic "something went wrong" dead-end.
  const [errorLines, setErrorLines] = useState<string[]>([]);
  // Phone is validated on blur (not with an HTML `pattern`) so the shopper
  // gets a readable, localised message instead of the browser's tooltip.
  const [phoneError, setPhoneError] = useState(false);
  /** Required fields the shopper tried to send empty (by field name). */
  const [missing, setMissing] = useState<ReadonlySet<string>>(new Set());
  // EC17: one stable idempotency key per order: reused while the order stays
  // the same (a re-tap after a lost answer) so the server dedupes, replaced
  // once anything in it changes, cleared on success. The Purchase event_id
  // the browser pixel and the server CAPI twin share travels with it.
  const orderKeyRef = useRef<OrderKey | null>(null);
  // Loyalty: the previous order number that proves the phone is the
  // customer's (the balance route answers nothing without it) + how many
  // points they redeem.
  const [pointsOrderNumber, setPointsOrderNumber] = useState("");
  const [redeemPoints, setRedeemPoints] = useState(0);
  // Referral: the friend's code (from a shared ?ref= link or typed) and the
  // server's verdict on it. The amount is previewed from the published
  // program; the server re-checks eligibility and prices it again at submit.
  const [referralCode, setReferralCode] = useState("");
  const [referralState, setReferralState] = useState<
    | { kind: "idle" }
    | { kind: "checking" }
    | { kind: "valid"; pct: number; max: number | null }
    | { kind: "invalid"; reason: "unknown" | "ineligible" | "off" }
  >({ kind: "idle" });
  const tenantId = ctx.tenant.id;
  const commerceRef = {
    current: (ctx.tenant as { store_config_v2?: StoreConfigV2 | null } | undefined)?.store_config_v2?.commerce,
  };
  const referralFieldId = useId();
  const [form, setForm] = useState({
    customer_name: "",
    phone: "",
    email: "",
    // Empty until chosen: a pre-selected Baghdad silently shipped orders to
    // the wrong governorate (and priced the wrong fee) when shoppers skipped
    // the field.
    governorate_code: "",
    city: "",
    address_details: "",
    notes: "",
    payment_method: "cod" as const,
  });
  const referralProgram = commerceRef.current?.referral;
  useEffect(() => {
    if (referralProgram?.enabled !== true) return;
    const captured = captureReferral(tenantId);
    if (captured) setReferralCode(captured);
  }, [referralProgram?.enabled]);
  useEffect(() => {
    if (referralProgram?.enabled !== true) return;
    const code = normalizeReferralCode(referralCode);
    if (!code) {
      setReferralState({ kind: "idle" });
      return;
    }
    let active = true;
    setReferralState({ kind: "checking" });
    const handle = setTimeout(() => {
      const params = new URLSearchParams({ tenant_id: tenantId, code });
      const buyer = normalizeIraqiMobile(form.phone);
      if (buyer) params.set("phone", buyer);
      fetch(`/api/referral/validate?${params.toString()}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { valid?: boolean; reason?: string; friend_discount_pct?: number; friend_max_discount_iqd?: number | null } | null) => {
          if (!active) return;
          if (d?.valid === true) {
            setReferralState({ kind: "valid", pct: d.friend_discount_pct ?? 0, max: d.friend_max_discount_iqd ?? null });
          } else {
            const reason = d?.reason;
            setReferralState({
              kind: "invalid",
              reason: reason === "ineligible" || reason === "off" ? reason : "unknown",
            });
          }
        })
        .catch(() => {
          if (active) setReferralState({ kind: "idle" });
        });
    }, 500);
    return () => {
      active = false;
      clearTimeout(handle);
    };
  }, [referralProgram?.enabled, referralCode, form.phone]);

  // What was typed before a reload of this tab, and the key of an order that
  // was sent and never answered (helpers/checkout-draft). Declared before the
  // customer-memory prefill, which only fills what is still blank.
  useEffect(() => {
    const draft = readCheckoutDraft(tenantId);
    if (!draft) return;
    orderKeyRef.current = draft.orderKey;
    setForm((prev) => mergeCheckoutDraft(prev, draft.form));
  }, [tenantId]);
  useEffect(() => {
    writeCheckoutDraft(tenantId, { form, orderKey: orderKeyRef.current });
  }, [tenantId, form]);
  /** Remember (or, with null, drop) the order that is waiting for its answer. */
  function keepOrderKey(key: OrderKey | null): void {
    orderKeyRef.current = key;
    writeCheckoutDraft(tenantId, { form, orderKey: key });
  }

  // A returning shopper's details, from THIS browser only — see
  // helpers/customer-memory for why nothing is looked up by phone. Applied
  // after mount so server HTML and first client render agree; only blank
  // fields are filled.
  const [recognised, setRecognised] = useState(false);
  useEffect(() => {
    const memory = readCustomerMemory(tenantId);
    if (!memory) return;
    setForm((prev) => prefillFromMemory(prev, memory).next);
    setRecognised(true);
  }, [tenantId]);
  // Declared after the prefill: what was typed before the scripts ran wins.
  const formRef = useRef<HTMLFormElement>(null);
  useEarlyFormInput(formRef);
  /** Around the form's own order button (the bottom bar watches it). */
  const ownButtonRef = useRef<HTMLDivElement>(null);
  function forgetMe(): void {
    clearCustomerMemory(tenantId);
    setRecognised(false);
    setForm((prev) => ({
      ...prev,
      customer_name: "",
      phone: "",
      governorate_code: "",
      city: "",
      address_details: "",
    }));
  }
  // A store keeps the copy it was seeded with; the old callout lines read as
  // today's words, the merchant's own as written (checkout_form.copy).
  const copy = withCurrentCheckoutCopy(props);
  const reassurance = resolveI18n(copy.reassurance_text_i18n, locale);
  const callPromise = resolveI18n(copy.call_promise_i18n, locale);
  const callPromiseNote = resolveI18n(copy.call_promise_note_i18n, locale);

  // R2b: broadcast the chosen governorate to the cart store so the order-summary
  // section (rendered separately) shows the SAME per-governorate fee as this CTA.
  useEffect(() => {
    setGovernorate(form.governorate_code || null);
  }, [form.governorate_code, setGovernorate]);

  // Abandoned-cart capture: once the shopper has items + a plausible Iraqi
  // phone, beacon the cart (with the name and address typed so far) so it
  // becomes an abandoned-checkout card for staff if they don't complete. Debounced; best-effort (keepalive) — failures are ignored,
  // and placing the order marks the cart recovered server-side.
  useEffect(() => {
    if (cartItems.length === 0 || inEditorPreview()) return;
    const recoveryPhone = normalizeIraqiMobile(form.phone);
    if (!recoveryPhone) return;
    const handle = setTimeout(() => {
      fetch("/api/cart/abandoned", {
        method: "POST",
        headers: { "content-type": "application/json" },
        keepalive: true,
        body: JSON.stringify({
          tenant_id: tenantId,
          phone: recoveryPhone,
          items: cartItems.map((i) => ({
            product_id: i.product_id,
            variant_id: i.variant_id ?? null,
            name: i.name,
            quantity: i.quantity,
            price: i.price,
          })),
          governorate: form.governorate_code,
          ...(form.customer_name.trim() ? { customer_name: form.customer_name.trim() } : {}),
          ...(form.address_details.trim() ? { address: form.address_details.trim() } : {}),
          locale,
        }),
      }).catch(() => {
        /* best-effort beacon */
      });
    }, 1500);
    return () => clearTimeout(handle);
  }, [cartItems, form.phone, form.governorate_code, form.customer_name, form.address_details, tenantId, locale]);

  // Pixel InitiateCheckout once the cart is on the checkout form (fires once).
  const initiateCheckoutFired = useRef(false);
  useEffect(() => {
    if (initiateCheckoutFired.current || items.length === 0) return;
    initiateCheckoutFired.current = true;
    // A cart on the checkout form is an order on the way: load the order
    // route now, while the shopper fills the form, not when they press the
    // button.
    warmOrderRoute(ORDER_ENDPOINT);
    trackPixel("InitiateCheckout", pixelContentsFromItems(items));
  }, [items]);

  // Per-governorate shipping engine — reads the published shipping config off
  // the tenant + the chosen governorate, so the CTA total matches what the
  // server records. Before one is picked: the fee every governorate pays for
  // this basket, else no total on the button yet (quoteDelivery, the order
  // summary's rule).
  const commerce = (
    ctx.tenant as { store_config_v2?: StoreConfigV2 | null } | undefined
  )?.store_config_v2?.commerce;
  const delivery = quoteDelivery(
    commerce,
    { subtotalIqd: subtotal, itemCount: items.length, offers: offerBasket(ctx.tenant, items) },
    form.governorate_code ? resolveGovernorate(form.governorate_code)?.code : null,
  );
  // Discount: preview the applied coupon (server re-validates + records it).
  const discount = computeDiscount(subtotal, couponCode, coupon ? [coupon] : null);
  const couponAmount = discount?.amount_iqd ?? 0;
  const bundleAmount = computeBundleDiscounts(
    items,
    commerce?.bundles,
  ).total_amount_iqd;
  // A friend's code does not stack on a coupon (the server applies the same rule).
  const referralWanted =
    referralState.kind === "valid" && couponAmount === 0
      ? computeReferralDiscount(subtotal, { enabled: true, friend_discount_pct: referralState.pct, friend_max_discount_iqd: referralState.max ?? undefined })
      : 0;
  // The shop's offer the cart meets ("10% off from 50,000"), for the
  // governorate picked here.
  const offerWanted = offerDiscount(ctx.tenant, items, form.governorate_code || null).amount;
  // Stacked exactly as the server stacks them — offer → coupon → bundle →
  // referral, each against what the previous left — so the preview total is
  // the one that gets recorded and the sum never exceeds the subtotal.
  const [offerApplied, couponApplied, bundleApplied, referralAmount] = stackDiscounts(subtotal, [
    offerWanted,
    couponAmount,
    bundleAmount,
    referralWanted,
  ]).applied;
  // Loyalty: preview the points redemption (server re-validates vs the
  // authoritative balance + config and records the real discount). Priced
  // against what the other discounts left, as the server prices it.
  const loyaltyCfg = commerce?.loyalty;
  const pointsBalance = useLoyaltyBalance({
    enabled: loyaltyCfg?.enabled === true,
    tenantId,
    phone: form.phone,
    orderNumber: pointsOrderNumber,
  });
  const pointsRedemption = computePointsRedemption({
    balance: pointsBalance ?? 0,
    requestedPoints: redeemPoints,
    subtotalIqd: subtotal - offerApplied - couponApplied - bundleApplied - referralAmount,
    cfg: loyaltyCfg,
  });
  const pointsDiscount = pointsRedemption.discount_iqd;
  // The shop's sorry credit goes last, as the server takes it.
  const sorryCredit = useSorryCredit(tenantId, form.phone);
  const { applied: discounts, total: discountAmount } = stackDiscounts(subtotal, [
    offerApplied,
    couponApplied,
    bundleApplied,
    referralAmount,
    pointsDiscount,
    sorryCredit.applies,
  ]);
  const creditApplied = discounts[5] ?? 0;
  // Credited by the database on delivery, never at placement, on the order's
  // price — which is stored net of every discount (loyalty_order_changed).
  const pointsToEarn = computePointsEarned(subtotal - discountAmount, loyaltyCfg);
  // Before delivery while the governorates' fees differ and none is picked:
  // the button names no total then (below), and the WhatsApp order marks
  // it «بدون التوصيل».
  const total = subtotal - discountAmount + (delivery.known ? delivery.fee_iqd : 0);
  // The server found the order costs more than this page worked out (a fee,
  // an offer or a code changed since it loaded): once told, the shopper
  // agrees to the server's total with the next tap.
  const { agreed, setAgreed } = useAgreedTotal(
    JSON.stringify([items, form.governorate_code, redeemPoints, normalizeReferralCode(referralCode), creditApplied]),
  );
  const payTotal = agreed ? agreed.total : total;
  const deliveryFee = agreed ? agreed.deliveryFee : delivery.known ? delivery.fee_iqd : null;
  // The receipt beside the form shows the same rows and the same total.
  useEffect(() => {
    useCheckoutReceipt.setState({ referral: referralAmount, points: pointsDiscount, credit: creditApplied, agreed });
  }, [referralAmount, pointsDiscount, creditApplied, agreed]);
  useEffect(() => {
    // Back from the thank-you page: the order is placed and the cart empty.
    const onReturn = (e: PageTransitionEvent) => {
      if (e.persisted) useCheckoutReceipt.setState({ placed: null });
    };
    window.addEventListener("pageshow", onReturn);
    return () => {
      window.removeEventListener("pageshow", onReturn);
      useCheckoutReceipt.setState(EMPTY_RECEIPT);
    };
  }, []);
  // The window the policy pages name, by the same rule (returnWindowDays).
  const returnsLabel = returnWindowLabel(commerce, locale);
  // The line under the payment block is a door-check slot (doorCheckSlot):
  // the merchant's own words as written; left empty, the platform's
  // door-check line while the shop has it on. Every store was once seeded
  // with a free-inspection promise to all, which now reads as unset.
  const reassuranceLine = doorCheckSlot(reassurance, commerce, locale);

  // Reset the chosen redemption when the phone or the proving order number
  // changes, so a number cannot spend another's points.
  useEffect(() => {
    setRedeemPoints(0);
  }, [form.phone, pointsOrderNumber]);

  const phone =
    (ctx.tenant as { contact_phone?: string | null } | undefined)
      ?.contact_phone ?? null;
  const waEnabled = isPlausiblePhone(phone);
  // EC26: the "order via WhatsApp instead" CTA now carries the WHOLE order —
  // every line (with variant + qty), the delivery details the shopper has
  // entered, and the total — so the merchant gets a real order, not a bare ping.
  // Recomputed each render so it reflects the current form state.
  const waGovernorate = IRAQ_GOVERNORATES.find(
    (g) => g.code === form.governorate_code,
  );
  const waHref =
    whatsappCartLink(
      phone,
      {
        items: items.map((i) => ({
          name: i.name,
          variant: i.variant_name,
          quantity: i.quantity,
        })),
        customer: {
          name: form.customer_name || undefined,
          phone: form.phone || undefined,
          governorate:
            (t ? waGovernorate?.name : waGovernorate?.name_en) || undefined,
          area: form.city || undefined,
          address: form.address_details || undefined,
        },
        total: { amount: formatPrice(payTotal, locale), withDelivery: delivery.known },
      },
      locale,
    ) ?? "#";

  // The order can be sent from the bottom bar, far from where the answer
  // is written: bring a refusal to the shopper. A look writes it over its own
  // button, which never leaves the screen.
  useEffect(() => {
    if (dressed || (status !== "error" && status !== "duplicate")) return;
    document.getElementById(submitErrorId)?.scrollIntoView({ block: "center" });
  }, [dressed, status, errorLines, submitErrorId]);

  function set<K extends keyof typeof form>(k: K, v: (typeof form)[K]) {
    setForm((st) => ({ ...st, [k]: v }));
  }

  function validatePhone(): boolean {
    const ok = isValidIraqiMobile(form.phone);
    setPhoneError(!ok);
    return ok;
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // Sent already, or placed and on the way to the thank-you page.
    if (items.length === 0 || submitting) return;
    // Spaces alone pass the browser's own check.
    const blank = Array.from(e.currentTarget.querySelectorAll<HTMLInputElement>("[required]")).filter((f) => f.value.trim() === "");
    if (blank.length > 0) {
      setMissing(new Set(blank.map((f) => f.name)));
      showField(blank[0]);
      return;
    }
    if (!validatePhone()) {
      showField(e.currentTarget.querySelector<HTMLInputElement>('input[name="phone"]'));
      return;
    }
    if (form.notes.length > NOTES_MAX_LENGTH) {
      setErrorLines([orderFieldMessage("notes", locale)]);
      setStatus("error");
      return;
    }
    if (needsDelivery && !deliveryPick) {
      setDeliveryMissing(true);
      document.getElementById(deliveryHeadingId)?.scrollIntoView({ block: "center" });
      return;
    }
    setDeliveryMissing(false);
    setStatus("submitting");
    setErrorLines([]);
    // What the shopper is ordering: the same again keeps its key, a change
    // gets a new one (orderKeyFor).
    const order = {
      tenant_id: ctx.tenant.id,
      ...form,
      // The server's `email` is `z.string().email().optional()` — an
      // empty string fails the format check (zod 4), so the field must
      // be ABSENT when the shopper leaves it blank.
      ...(form.email.trim() === "" ? { email: undefined } : {}),
      items,
      ...(couponCode ? { coupon_code: couponCode } : {}),
      // The server re-checks the proving order number before it spends.
      ...(redeemPoints > 0
        ? { redeem_points: redeemPoints, loyalty_order_number: pointsOrderNumber.trim() }
        : {}),
      ...(referralState.kind === "valid" && normalizeReferralCode(referralCode)
        ? { referral_code: normalizeReferralCode(referralCode) }
        : {}),
      ...(deliveryPick ? { delivery: { date: deliveryPick.date, window_id: deliveryPick.window_id } } : {}),
    };
    const orderKey = orderKeyFor(orderKeyRef.current, JSON.stringify(order));
    // Written before the request, so a reload while it runs still knows it.
    keepOrderKey(orderKey);
    // A deadline per attempt and one resend of this same body, so the same
    // key, when an attempt is not answered (helpers/submit-order). A bare
    // fetch here had no deadline: on a stalled connection the spinner ran
    // until the shopper gave up. The spinner stays up through the resend.
    const outcome = await postOrderWithResubmit(
      ORDER_ENDPOINT,
      JSON.stringify({
        ...order,
        subtotal,
        // The total on the button: an order that costs more is not placed.
        ...(delivery.known ? { shown_total: payTotal } : {}),
        locale,
        idempotency_key: orderKey.key,
        event_id: orderKey.eventId,
        ...offersShown(liveOffersOf(ctx.tenant), items, commerce?.shipping, form.governorate_code || null),
        ab_test_arms: ctx.runtime.ab_test_arms,
      }),
    );
    if (outcome.kind === "unconfirmed") {
      // Neither attempt was answered. The request may still have reached the
      // server and placed the order, so the idempotency key is kept: the
      // shopper's next tap replays that order instead of placing a second one.
      setErrorLines([s("errNetwork")]);
      setStatus("error");
      return;
    }
    if (!outcome.ok) {
      // EC24: the server reports WHICH lines failed and why — self-heal the
      // cart (remove unavailable lines, re-price changed ones) so the shopper
      // can review + re-confirm instead of looping on a generic error. A new
      // idempotency key marks the corrected cart as a fresh order.
      const refusal = readOrderRefusal(outcome.data);
      // The discount code was refused (submitCheckout's couponRefused): take
      // it off the cart, keep everything else, and let the next tap place the
      // order without it. Nothing was placed, so the corrected cart is a fresh
      // order with a new idempotency key.
      const { couponRefused, pointsRefused, issues, totalChanged } = refusal;
      if (couponRefused) {
        setCoupon(null);
        keepOrderKey(null);
        setErrorLines([s(couponRefused === "used_by_phone" ? "errCouponUsedByPhone" : "errCouponUsedUp")]);
        setStatus("error");
        return;
      }
      // An offer or a code this page counted no longer holds. Nothing was
      // placed: the page takes the prices that hold now, and the next tap is
      // a fresh order at the total then shown.
      if (offersChanged(outcome.data)) {
        keepOrderKey(null);
        setErrorLines([(t && refusal.error) || s("errOffersChanged")]);
        setStatus("error");
        return;
      }
      if (pointsRefused) {
        setRedeemPoints(0);
        keepOrderKey(null);
        setErrorLines([s("errPointsChanged")]);
        setStatus("error");
        return;
      }
      if (totalChanged) {
        if (totalChanged.couponEnded) setCoupon(null);
        setAgreed(totalChanged);
      }
      // Describe before mutating: once a line is removed its name is gone.
      const lines = issues.map((it) =>
        describeIssue(
          it,
          items.find(
            (i) =>
              i.product_id === it.product_id &&
              (i.variant_id ?? null) === (it.variant_id ?? null) &&
              (it.line_key === undefined || i.line_key === it.line_key),
          ),
          locale,
        ),
      );
      for (const it of issues) {
        if (
          it.reason === "price_changed" &&
          typeof it.new_price === "number"
        ) {
          updatePrice(it.product_id, it.variant_id, it.new_price, it.line_key);
        } else {
          removeItem(it.product_id, it.variant_id, it.line_key);
        }
      }
      if (issues.length > 0) {
        keepOrderKey(null);
        setErrorLines([
          namedSubmit ? s("errReviewAction").replace("{action}", () => namedSubmit) : s("errReview"),
          ...lines,
        ]);
      } else {
        setErrorLines([refusalMessage(refusal, locale) ?? s("errGeneric")]);
      }
      setStatus("error");
      return;
    }
    const data = readPlacedOrder(outcome.data);
    if (data.duplicate === true) {
      // That order was counted when it was placed, so no Purchase fires
      // and there is no new order for the thank-you page; the cart stays
      // as it is because nothing new was placed.
      keepOrderKey(null);
      setStatus("duplicate");
      return;
    }
    const orderNumber = data.orderNumber ?? "";
    if (referralState.kind === "valid") clearCapturedReferral(tenantId);
    // Remember the shopper for next time — in their browser only.
    writeCustomerMemory(tenantId, {
      customer_name: form.customer_name.trim(),
      phone: form.phone.trim(),
      governorate_code: form.governorate_code,
      city: form.city.trim() || undefined,
      address_details: form.address_details.trim(),
    });
    // Stash the just-placed order for the thank-you recap. This is the
    // privacy-safe path (only the buyer's browser holds it) — never fetch
    // an order by number on the public success page (enumeration risk).
    try {
      sessionStorage.setItem(
        "schn:last-order",
        JSON.stringify({
          number: orderNumber,
          // The order id and the server's proof let the thank-you page's
          // post-purchase offer act on THIS order and no other. Session
          // storage only, like the rest of the stash; additive, so older
          // readers ignore them.
          order_id: data.orderId ?? null,
          upsell_token: data.upsellToken ?? null,
          // A post-purchase deal is coming: the thank-you page opens covered
          // until it is on screen (app/deal-cover).
          deal_pending: data.dealPending === true,
          // Lets the thank-you page greet the buyer by name; optional so
          // older readers of the stash keep working unchanged.
          customer_name: form.customer_name.trim(),
          items: items.map((i) => ({
            name: i.name,
            variant: i.variant_name ?? null,
            qty: i.quantity,
            price: i.price,
            // A look shows the ordered pieces on its thank-you page.
            image: i.image_url ?? null,
          })),
          subtotal,
          // The receipt's delivery line, as the server recorded it.
          delivery_fee: data.deliveryFee ?? null,
          credit: data.credit ?? null,
          total: data.total ?? subtotal,
          ts: Date.now(),
        }),
      );
    } catch {
      /* sessionStorage unavailable — the recap just won't render */
    }
    // The order is placed: settle the cart and keys now, before anything
    // async, so nothing later (a slow hash below) can leave them half-done.
    useCheckoutReceipt.setState({ placed: items });
    clearCart();
    // EC17: order placed — retire the key so a future order isn't deduped
    // against this one.
    orderKeyRef.current = null;
    clearCheckoutDraft(tenantId);
    // Pixel Purchase — same event_id the server sent to CAPI (dedup),
    // handed to the thank-you page so the navigation below cannot cancel
    // it (helpers/pixels handOffPurchase).
    await handOffPurchase({
      tenantId,
      phone: form.phone,
      data: pixelContentsFromItems(items),
      eventId: orderKey.eventId,
    });
    setStatus("ok");
    // Navigate to the celebratory thank-you page (full nav keeps the stash).
    window.location.href = `${base}/checkout/success${
      orderNumber ? `?order=${encodeURIComponent(orderNumber)}` : ""
    }`;
  }

  // Fields read from the reading edge, as the express form's do.
  const inputCls = soft
    ? cn(SOFT_FIELD, rtl ? "text-right" : "text-left")
    : cn(
        "w-full px-3 py-3 font-body text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus",
        readingTextClass(locale),
      );
  const inputStyle: React.CSSProperties | undefined = soft
    ? undefined
    : {
        backgroundColor: "var(--bk-surface, #ffffff)",
        border: FIELD_BORDER,
        borderRadius: "var(--bk-radius-input, 0.75rem)",
        color: "var(--bk-ink, #1a1a1a)",
      };
  const labelCls = soft
    ? cn(SOFT_LABEL, rtl ? "text-right" : "text-left")
    : cn("block font-label font-bold text-xs bk-caps tracking-[0.2em] text-bk-ink-soft mb-bk-2xs", readingTextClass(locale));
  // A missed field says so under itself, in the store's words. The browser's
  // own bubble names one field at a time and speaks the phone's language,
  // which on many Iraqi phones is English.
  const isMissing = (name: string, value: string) => missing.has(name) && value.trim() === "";
  const missingId = (name: string) => `${missingIdBase}-${name}`;
  const requiredField = (name: string, value: string) => ({
    required: true,
    "aria-invalid": isMissing(name, value) || undefined,
    "aria-describedby": isMissing(name, value) ? missingId(name) : undefined,
    onInvalid: (e: React.InvalidEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      const field = e.currentTarget;
      if (!field.validity.valueMissing) return;
      e.preventDefault();
      setMissing((seen) => new Set(seen).add(name));
      if (field.form?.querySelector("[name]:invalid") === field) showField(field);
    },
  });
  const fieldStyle = (name: string, value: string): React.CSSProperties | undefined =>
    inputStyle && isMissing(name, value) ? { ...inputStyle, borderColor: "var(--bk-danger, #dc2626)" } : inputStyle;
  const missingLine = (name: string, value: string) =>
    isMissing(name, value) ? (
      <span
        id={missingId(name)}
        role="alert"
        data-missing-field={name}
        className={cn("mt-bk-2xs block font-label font-bold text-xs text-bk-danger", readingTextClass(locale))}
      >
        <bdi>{s("required")}</bdi>
      </span>
    ) : null;

  const rowCls = readingRowClass(locale);

  const steps = [s("stepCart"), s("stepDetails"), s("stepConfirm")];
  const busyLabel = placed ? s("orderReceived") : s("placingOrder");
  // A pill is a label like any trust row's (shownLabel): a door-check pill
  // only while the door check is on, the delivery-time label as the shop's
  // delivery time, any other as written. A pill with no words shows
  // nothing: the ones every store was seeded with read as gone
  // (checkout_form.copy).
  const pills = [
    ...(copy.trust_pills ?? []).flatMap((p) => {
      const shown = shownLabel(resolveI18n(p.label_i18n, locale), commerce, locale);
      return shown ? [{ label: shown.text, icon: p.icon }] : [];
    }),
    ...(returnsLabel ? [{ label: returnsLabel, icon: "cached" }] : []),
  ];

  // Reached with nothing to order (a bookmark, a back button after an
  // order): a form whose button can never work is a dead end. Only once the
  // saved cart has loaded, and only at rest: a placed order clears the cart
  // while it is still "submitting", on its way to the thank-you page.
  if (cartLoaded && items.length === 0 && status === "idle") {
    return <EmptyCartState message={cs("emptyCart", locale)} locale={locale} soft={soft} dressed={dressed} />;
  }

  return (
    <section className="px-4 py-bk-section-dense" {...(dressed && dressAs("form", locale))}>
      <div className="mx-auto max-w-2xl space-y-bk-md">
        {/* Step indicator — not in soft: the express path has no steps,
            and «التأكيد» would be a third name for the order action. */}
        {!soft && (
        <ol className={cn("flex items-center justify-center gap-bk-xs font-label font-bold text-xs bk-caps tracking-[0.15em]", readingRowClass(locale))}>
          {steps.map((label, i) => {
            const active = i === 1; // "Details" is the current step
            return (
              <li key={label} className={cn("flex items-center gap-bk-xs", readingRowClass(locale))}>
                <span
                  className="px-2.5 py-1"
                  aria-current={active ? "step" : undefined}
                  style={
                    active
                      ? {
                          backgroundColor: "var(--bk-accent, #ffd84a)",
                          color: "var(--bk-on-accent, #1a1a1a)",
                          border: INK_BORDER,
                          borderRadius: "var(--bk-radius-pill, 9999px)",
                        }
                      : { color: "var(--bk-ink-soft, rgb(26 26 26 / 0.7))" }
                  }
                >
                  {label}
                </span>
                {i < steps.length - 1 && (
                  <span aria-hidden="true" className="text-bk-ink-faint">
                    {rtl ? "‹" : "›"}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
        )}

        {/* "We'll contact you to confirm" reassurance callout */}
        {callPromise && (
          <div
            className={cn(soft && SOFT_CARD, "flex items-start gap-3 p-bk-md", rtl && "flex-row-reverse text-right")}
            style={
              soft
                ? undefined
                : {
                    backgroundColor: ACCENT_TINT,
                    color: "var(--bk-ink, #1a1a1a)",
                    borderRadius: "var(--bk-radius-card, 1rem)",
                  }
            }
          >
            <MaterialIcon name="call" className="text-2xl shrink-0" />
            <div>
              <p
                className="font-display font-black text-base leading-tight"
                data-i18n-field="call_promise_i18n"
              >
                {callPromise}
              </p>
              {callPromiseNote && (
                <p
                  className="font-body text-sm leading-snug text-bk-ink-soft"
                  data-i18n-field="call_promise_note_i18n"
                >
                  {callPromiseNote}
                </p>
              )}
            </div>
          </div>
        )}

        <div
          className={soft ? cn(SOFT_CARD, "px-4 py-5") : "p-bk-lg sm:p-bk-xl"}
          data-checkout-style={soft ? "soft" : undefined}
          style={
            soft
              ? undefined
              : {
                  backgroundColor: "var(--bk-surface, #ffffff)",
                  color: "var(--bk-ink, #1a1a1a)",
                  border: INK_BORDER,
                  borderRadius: "var(--bk-radius-card, 1rem)",
                  boxShadow: "var(--bk-shadow-card, 4px 4px 0px 0px #1a1a1a)",
                }
          }
        >
          {/* The checkout page has no other heading, so this is its h1. */}
          {soft ? (
            <ChapterHeading
              as="h1"
              locale={locale}
              title={dressed ? <Poster text={s("deliveryDetails")} perLine={99} /> : s("deliveryDetails")}
            />
          ) : (
          <CenteredSectionHeader
            as="h1"
            align="reading"
            locale={locale}
            title={s("deliveryDetails")}
            className="mb-bk-md"
          />
          )}
          <form
            ref={formRef}
            id={formId}
            {...EARLY_FORM}
            suppressHydrationWarning // data-early-submit (helpers/early-form)
            onSubmit={onSubmit}
            className="space-y-bk-sm"
          >
            {recognised && (
              <p
                data-testid="welcome-back"
                className={cn("flex items-center justify-between gap-bk-xs rounded-bk-input bg-bk-decor-a/40 px-3 py-2 text-xs sm:text-sm text-bk-ink", rowCls)}
              >
                <span className={cn("inline-flex items-center gap-1.5", rowCls)}>
                  <MaterialIcon name="waving_hand" className="text-sm" />
                  <bdi className={readingTextClass(locale)}>{s("welcomeBack")}</bdi>
                </span>
                <button
                  type="button"
                  onClick={forgetMe}
                  className="shrink-0 font-semibold underline underline-offset-2"
                >
                  {s("notYou")}
                </button>
              </p>
            )}
            <label className="block">
              <span className={labelCls}>{s("fullName")}</span>
              <input
                type="text"
                name="name"
                autoComplete="name"
                {...requiredField("name", form.customer_name)}
                value={form.customer_name}
                onChange={(e) => set("customer_name", e.target.value)}
                className={inputCls}
                style={fieldStyle("name", form.customer_name)}
              />
              {missingLine("name", form.customer_name)}
            </label>

            {/* Phone with +964 prefix */}
            <div>
              <label className="block">
                <span className={labelCls}>{s("phone")}</span>
                {soft ? (
                  // The prefix and the number share one field outline; an
                  // LTR document already puts +964 first, so no `dir`.
                  <div
                    className={cn(
                      "flex overflow-hidden rounded-bk-input border-bk bg-bk-surface focus-within:ring-2 focus-within:ring-bk-focus",
                      phoneError || isMissing("phone", form.phone) ? "border-bk-danger" : "border-bk-divider",
                    )}
                  >
                    <span className="flex shrink-0 items-center bg-bk-surface-alt px-3 font-bk-display text-base font-black text-bk-ink">
                      +964
                    </span>
                    <input
                      type="tel"
                      name="phone"
                      {...requiredField("phone", form.phone)}
                      inputMode="tel"
                      autoComplete="tel-national"
                      placeholder="770 000 0000"
                      value={form.phone}
                      onChange={(e) => {
                        set("phone", e.target.value);
                        if (phoneError) setPhoneError(false);
                      }}
                      onBlur={() => {
                        if (form.phone.trim() !== "") validatePhone();
                      }}
                      aria-invalid={phoneError || isMissing("phone", form.phone) || undefined}
                      aria-describedby={phoneError ? phoneErrorId : isMissing("phone", form.phone) ? missingId("phone") : undefined}
                      className="min-h-[52px] w-full min-w-0 bg-transparent px-4 font-bk-body text-base text-bk-ink placeholder:text-bk-ink-faint focus-visible:outline-none"
                    />
                  </div>
                ) : (
                <div className="flex" dir="ltr">
                  <span
                    className="inline-flex items-center px-3 font-display font-black text-base shrink-0"
                    style={{
                      backgroundColor: ACCENT_TINT,
                      color: "var(--bk-ink, #1a1a1a)",
                      border: FIELD_BORDER,
                      borderRight: "none",
                      borderRadius:
                        "var(--bk-radius-input, 0.75rem) 0 0 var(--bk-radius-input, 0.75rem)",
                    }}
                  >
                    +964
                  </span>
                  <input
                    type="tel"
                    name="phone"
                    {...requiredField("phone", form.phone)}
                    inputMode="tel"
                    autoComplete="tel-national"
                    placeholder="770 000 0000"
                    value={form.phone}
                    onChange={(e) => {
                      set("phone", e.target.value);
                      if (phoneError) setPhoneError(false);
                    }}
                    onBlur={() => {
                      if (form.phone.trim() !== "") validatePhone();
                    }}
                    aria-invalid={phoneError || isMissing("phone", form.phone) || undefined}
                    aria-describedby={phoneError ? phoneErrorId : isMissing("phone", form.phone) ? missingId("phone") : undefined}
                    className={cn(inputCls, "text-left")}
                    style={{
                      ...inputStyle,
                      borderRadius:
                        "0 var(--bk-radius-input, 0.75rem) var(--bk-radius-input, 0.75rem) 0",
                      ...(phoneError || isMissing("phone", form.phone)
                        ? { borderColor: "var(--bk-danger, #dc2626)" }
                        : {}),
                    }}
                  />
                </div>
                )}
              </label>
              {!phoneError && missingLine("phone", form.phone)}
              {phoneError && (
                <p
                  id={phoneErrorId}
                  role="alert"
                  className="mt-bk-2xs font-label font-bold text-xs text-bk-danger"
                >
                  {s("phoneInvalid")}
                </p>
              )}
            </div>

            {props.require_email && (
              <label className="block">
                <span className={labelCls}>{s("email")}</span>
                <input
                  type="email"
                  name="email"
                  inputMode="email"
                  autoComplete="email"
                  {...requiredField("email", form.email)}
                  value={form.email}
                  onChange={(e) => set("email", e.target.value)}
                  className={inputCls}
                  style={fieldStyle("email", form.email)}
                />
                {missingLine("email", form.email)}
              </label>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-bk-sm">
              <label className="block">
                <span className={labelCls}>{s("governorate")}</span>
                <select
                  name="governorate"
                  autoComplete="address-level1"
                  {...requiredField("governorate", form.governorate_code)}
                  value={form.governorate_code}
                  onChange={(e) => set("governorate_code", e.target.value)}
                  className={inputCls}
                  style={fieldStyle("governorate", form.governorate_code)}
                >
                  <option value="" disabled>
                    {s(dressed ? "choose" : "governoratePlaceholder")}
                  </option>
                  {IRAQ_GOVERNORATES.map((g) => (
                    <option key={g.code} value={g.code}>
                      {governorateLabel(g.code, locale)}
                    </option>
                  ))}
                </select>
                {missingLine("governorate", form.governorate_code)}
              </label>
              <RoadNotice
                settings={commerce}
                governorate={form.governorate_code}
                locale={locale}
                className="sm:order-last sm:col-span-2"
              />
              <label className="block">
                <span className={labelCls}>{s("area")}</span>
                <input
                  type="text"
                  name="city"
                  autoComplete="address-level2"
                  {...requiredField("city", form.city)}
                  value={form.city}
                  onChange={(e) => set("city", e.target.value)}
                  className={inputCls}
                  style={fieldStyle("city", form.city)}
                />
                {missingLine("city", form.city)}
              </label>
            </div>

            <label className="block">
              <span className={labelCls}>{s("address")}</span>
              <textarea
                name="address"
                autoComplete="street-address"
                {...requiredField("address", form.address_details)}
                rows={3}
                placeholder={s("addressPlaceholder")}
                value={form.address_details}
                onChange={(e) => set("address_details", e.target.value)}
                className={cn(inputCls, "resize-y")}
                style={fieldStyle("address", form.address_details)}
              />
              {missingLine("address", form.address_details)}
            </label>

            {(props.require_notes || form.notes) && (
              <label className="block">
                <span className={labelCls}>
                  {s("notes")}{" "}
                  {!props.require_notes && (
                    <span className="text-bk-ink-faint normal-case">
                      {s("optional")}
                    </span>
                  )}
                </span>
                <textarea
                  name="notes"
                  rows={2}
                  {...(props.require_notes ? requiredField("notes", form.notes) : {})}
                  value={form.notes}
                  onChange={(e) => set("notes", e.target.value)}
                  className={cn(inputCls, "resize-y")}
                  style={fieldStyle("notes", form.notes)}
                />
                {missingLine("notes", form.notes)}
              </label>
            )}

            {needsDelivery && deliveryOptions && (
              <div data-checkout-delivery-when>
                <span id={deliveryHeadingId} className={labelCls}>
                  {s("deliveryWhen")}
                </span>
                <DeliveryChips
                  tenantId={ctx.tenant.id}
                  options={deliveryOptions}
                  selected={deliveryPick}
                  locale={locale}
                  labelledBy={deliveryHeadingId}
                  invalid={deliveryMissing && !deliveryPick}
                />
                {deliveryMissing && !deliveryPick && (
                  <span role="alert" className={cn("mt-bk-2xs block font-label font-bold text-xs text-bk-danger", readingTextClass(locale))}>
                    <bdi>{s("errDeliveryWhen")}</bdi>
                  </span>
                )}
              </div>
            )}

            {/* Payment method — COD is the only option on a COD store, shown
                as the selected state so the shopper sees what happens next. */}
            <fieldset className="space-y-bk-xs pt-bk-2xs">
              <legend
                className={
                  soft
                    ? cn("mb-1 w-full font-bk-body text-[13px] font-bold text-bk-ink-soft", rtl ? "text-right" : "text-left")
                    : cn("mb-bk-xs w-full font-display font-black text-base bk-caps", readingTextClass(locale))
                }
              >
                {s("paymentMethod")}
              </legend>
              {soft ? (
                // D4: the chosen method is a fact, not a success state —
                // ink icon and check on the quiet surface, no green.
                <div
                  className={cn(
                    "flex min-h-[52px] items-center gap-3 rounded-bk-input border-bk border-bk-divider bg-bk-surface-alt px-4",
                    rtl && "flex-row-reverse",
                  )}
                >
                  <MaterialIcon name="payments" className="shrink-0 text-2xl text-bk-ink" />
                  <span className={cn("flex-1 font-bk-body text-[15px] font-bold text-bk-ink", rtl ? "text-right" : "text-left")}>
                    {s("cod")}
                  </span>
                  <MaterialIcon name="check_circle" className="shrink-0 text-2xl text-bk-ink" />
                </div>
              ) : (
              <div
                className={cn("flex items-center gap-3 px-4 py-3", readingRowClass(locale))}
                style={{
                  backgroundColor:
                    "color-mix(in srgb, var(--bk-success, #7cf0bd) 18%, transparent)",
                  color: "var(--bk-ink, #1a1a1a)",
                  border: INK_BORDER,
                  borderRadius: "var(--bk-radius-input, 0.75rem)",
                  boxShadow: "var(--bk-shadow-button, 2px 2px 0px 0px #1a1a1a)",
                }}
              >
                <MaterialIcon name="payments" className="text-2xl" />
                <span className={cn("flex-1 font-display font-black text-base bk-caps", readingTextClass(locale))}>
                  {s("cod")}
                </span>
                <MaterialIcon
                  name="check_circle"
                  className="text-2xl text-bk-success"
                />
              </div>
              )}
            </fieldset>

            {/* Trust pills */}
            {pills.length > 0 && (
              <ul className={cn("-mx-1 flex flex-wrap gap-bk-xs pt-bk-2xs", rowCls)}>
                {pills.map((pill) => (
                  <li
                    key={pill.label}
                    className={cn(
                      "inline-flex items-center gap-2 px-3 py-1.5 text-xs font-bold",
                      rowCls,
                      soft ? "rounded-bk-pill bg-bk-surface-alt font-bk-body text-bk-ink" : "font-label bk-caps",
                    )}
                    style={
                      soft
                        ? undefined
                        : {
                            backgroundColor: "var(--bk-surface-alt, #f7f4ee)",
                            color: "var(--bk-ink, #1a1a1a)",
                            border: INK_BORDER,
                            borderRadius: "var(--bk-radius-pill, 9999px)",
                          }
                    }
                  >
                    {pill.icon && (
                      <MaterialIcon name={pill.icon} className="text-base" />
                    )}
                    {pill.label}
                  </li>
                ))}
              </ul>
            )}

            {reassuranceLine && (
              soft ? (
                // D4: yellow is the order action only — the eye is ink.
                <p className={cn("flex items-center gap-2 font-bk-body text-[13px] text-bk-ink-soft", rtl && "flex-row-reverse")}>
                  <MaterialIcon name="visibility" className="shrink-0 text-xl text-bk-ink" />
                  <span data-i18n-field={reassuranceLine.own ? "reassurance_text_i18n" : undefined} className={rtl ? "text-right" : "text-left"}>
                    {reassuranceLine.text}
                  </span>
                </p>
              ) : (
              <p className={cn("flex items-center gap-2 font-body text-sm text-bk-ink-soft", readingRowClass(locale))}>
                <MaterialIcon name="visibility" className="shrink-0 text-xl text-bk-primary-text" />
                <span data-i18n-field={reassuranceLine.own ? "reassurance_text_i18n" : undefined} className={readingTextClass(locale)}>
                  {reassuranceLine.text}
                </span>
              </p>
              )
            )}

            {referralProgram?.enabled === true && (
              <div data-testid="referral-field" className="space-y-1">
                <label className={labelCls} htmlFor={referralFieldId}>
                  {s("referralLabel")}
                </label>
                <input
                  id={referralFieldId}
                  type="text"
                  name="referral_code"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  dir="ltr"
                  maxLength={12}
                  placeholder={s("referralPlaceholder")}
                  value={referralCode}
                  onChange={(e) => setReferralCode(e.target.value)}
                  aria-invalid={referralState.kind === "invalid" || undefined}
                  aria-describedby={referralState.kind === "idle" ? undefined : `${referralFieldId}-status`}
                  className={inputCls}
                  style={inputStyle}
                />
                {referralState.kind !== "idle" && (
                  <p
                    id={`${referralFieldId}-status`}
                    role="status"
                    data-referral-state={referralState.kind}
                    className={`font-body text-xs ${referralState.kind === "invalid" ? "text-bk-danger" : "text-bk-ink-soft"}`}
                  >
                    {referralState.kind === "checking"
                      ? "…"
                      : referralState.kind === "valid"
                        ? s("referralOff").replace("{amount}", `−${formatPrice(referralAmount, locale)}`)
                        : referralState.reason === "ineligible"
                          ? s("referralIneligible")
                          : s("referralUnknown")}
                  </p>
                )}
              </div>
            )}

            {pointsToEarn > 0 && (
              <p
                data-points-to-earn={pointsToEarn}
                className={cn("flex items-center gap-1.5 font-body text-sm text-bk-ink-soft", rowCls)}
              >
                <MaterialIcon name="loyalty" className="shrink-0 text-base" />
                {s("earnOnDelivery").replace("{points}", formatPoints(pointsToEarn, locale))}
              </p>
            )}

            {/* Loyalty: a previous order number proves the phone is theirs */}
            {loyaltyCfg?.enabled && normalizeIraqiMobile(form.phone) && (
              <label className="block" data-testid="checkout-points-order">
                <span className={labelCls}>{s("pointsOrderLabel")}</span>
                <input
                  name="loyalty_order_number"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  dir="ltr"
                  value={pointsOrderNumber}
                  onChange={(e) => setPointsOrderNumber(e.target.value)}
                  placeholder={s("pointsOrderPlaceholder")}
                  className={cn(inputCls, "tabular-nums")}
                  style={inputStyle}
                />
              </label>
            )}

            {/* Loyalty points redemption */}
            {loyaltyCfg?.enabled && (pointsBalance ?? 0) > 0 && (
              <div
                className={soft ? cn(SOFT_CARD, "space-y-bk-xs p-bk-sm") : "space-y-bk-xs p-bk-sm"}
                style={
                  soft
                    ? undefined
                    : {
                        backgroundColor: ACCENT_TINT,
                        border: INK_BORDER,
                        borderRadius: "var(--bk-radius-input, 0.75rem)",
                      }
                }
              >
                <div className={cn("flex items-center justify-between gap-bk-sm", rowCls)}>
                  <span className={cn("inline-flex items-center gap-2 font-display font-black text-sm bk-caps tabular-nums", rowCls)}>
                    <MaterialIcon name="loyalty" className="text-xl" />
                    {s("youHavePoints").replace("{points}", formatPoints(pointsBalance ?? 0, locale))}
                  </span>
                  <button
                    type="button"
                    onClick={() => setRedeemPoints(pointsBalance ?? 0)}
                    className="min-h-11 font-label font-bold text-xs bk-caps underline"
                  >
                    {s("useAll")}
                  </button>
                </div>
                <div className={cn("flex items-center gap-bk-sm", rowCls)}>
                  <input
                    type="number"
                    min={0}
                    max={pointsBalance ?? 0}
                    inputMode="numeric"
                    value={redeemPoints || ""}
                    placeholder="0"
                    aria-label={s("pointsToUse")}
                    onChange={(e) => {
                      const n = Math.max(
                        0,
                        Math.floor(Number(e.target.value) || 0),
                      );
                      setRedeemPoints(Math.min(n, pointsBalance ?? 0));
                    }}
                    className={cn(inputCls, "w-24 tabular-nums")}
                    style={inputStyle}
                  />
                  <span className="font-label font-bold text-sm tabular-nums">
                    {pointsDiscount > 0
                      ? t
                        ? `خصم −${formatPrice(pointsDiscount, locale)}`
                        : `−${formatPrice(pointsDiscount, locale)} off`
                      : s("enterPoints")}
                  </span>
                </div>
              </div>
            )}

            <SorryCreditLine credit={sorryCredit} used={creditApplied} locale={locale} />

            {/* Primary CTA with running total. Stays focusable while pending
                (aria-busy/aria-disabled) so focus isn't dropped mid-submit. */}
            <div ref={ownButtonRef}>
            {soft ? (
              <button
                type="submit"
                className={SOFT_PRIMARY}
                disabled={items.length === 0}
                aria-busy={submitting || undefined}
                aria-disabled={submitting || undefined}
                aria-describedby={
                  status === "error" && errorLines.length > 0
                    ? submitErrorId
                    : undefined
                }
              >
                <SoftPrimaryBody
                  label={submitting ? busyLabel : submitLabel}
                  labelField={namedSubmit ? "submit_label_i18n" : undefined}
                  sub={
                    !submitting && items.length > 0 && delivery.known ? (
                      dressed ? <PriceParts amount={payTotal} locale={locale} /> : <bdi>{formatPrice(payTotal, locale)}</bdi>
                    ) : undefined
                  }
                  rtl={rtl}
                  busy={submitting}
                />
              </button>
            ) : (
            <ChunkyButton
              type="submit"
              bg="pink"
              size="lg"
              fullWidth
              disabled={items.length === 0}
              aria-busy={submitting || undefined}
              aria-disabled={submitting || undefined}
              aria-describedby={
                status === "error" && errorLines.length > 0
                  ? submitErrorId
                  : undefined
              }
            >
              {submitting ? (
                <>
                  <MaterialIcon
                    name="progress_activity"
                    className="animate-spin motion-reduce:animate-none"
                  />
                  {busyLabel}
                </>
              ) : (
                <span className={cn("inline-flex items-center gap-2", readingRowClass(locale))}>
                  <bdi>
                    {submitLabel}
                    {items.length > 0 && delivery.known && (
                      <>
                        {" — "}
                        <bdi className="tabular-nums">
                          {formatPrice(payTotal, locale)}
                        </bdi>
                      </>
                    )}
                  </bdi>
                  <MaterialIcon name={rtl ? "arrow_back" : "arrow_forward"} />
                </span>
              )}
            </ChunkyButton>
            )}
            </div>
            {!soft && (
            <p className="text-center font-body text-xs text-bk-ink-soft">
              {s("finePrint")}
            </p>
            )}

            {/* WhatsApp alternative — soft: the express page's green row,
                named as its tile is («اطلب عبر واتساب»). */}
            {waEnabled && soft && (
              <SoftWhatsappLink href={waHref} label={cs("orderOnWhatsapp", locale)} rtl={rtl} />
            )}
            {waEnabled && !soft && (
              <>
                <div className="my-bk-2xs flex items-center gap-bk-sm">
                  <span
                    aria-hidden="true"
                    className="flex-1"
                    style={{
                      height: "var(--bk-border-thickness, 3px)",
                      backgroundColor:
                        "var(--bk-divider, rgb(26 26 26 / 0.15))",
                    }}
                  />
                  <span className="font-display font-black text-sm bk-caps text-bk-ink-soft">
                    {s("or")}
                  </span>
                  <span
                    aria-hidden="true"
                    className="flex-1"
                    style={{
                      height: "var(--bk-border-thickness, 3px)",
                      backgroundColor:
                        "var(--bk-divider, rgb(26 26 26 / 0.15))",
                    }}
                  />
                </div>
                <WhatsAppButton href={waHref} tone="outline" fullWidth>
                  {s("whatsappInstead")}
                </WhatsAppButton>
              </>
            )}

            {status === "ok" && (
              <p className="font-label font-bold text-sm text-bk-success">
                {s("orderReceived")}
              </p>
            )}
            {status === "duplicate" && (
              <p id={submitErrorId} role="status" className="font-label font-bold text-sm text-bk-success">
                {s("alreadyOrdered")}
              </p>
            )}
            {status === "error" && errorLines.length > 0 && (
              <div
                id={submitErrorId}
                role="alert"
                className="space-y-bk-2xs font-label font-bold text-sm text-bk-danger"
              >
                {errorLines.map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
              </div>
            )}
          </form>
        </div>
      </div>
      {!dressed && cartLoaded && items.length > 0 && (
        <OrderBar
          formId={formId}
          formRef={formRef}
          ownButtonRef={ownButtonRef}
          items={items}
          total={payTotal}
          delivery={deliveryFee === null ? "unknown" : deliveryFee === 0 ? "free" : "included"}
          deliveryTime={!needsDelivery ? "none" : deliveryPick ? "picked" : "missing"}
          label={namedSubmit || s("placeOrderShort")}
          busyLabel={busyLabel}
          busy={submitting}
          soft={soft}
          locale={locale}
        />
      )}
    </section>
  );
}
