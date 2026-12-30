// =====================================================================
// Policy pages — written from the shop's own settings
// =====================================================================
// Every new store used to be seeded with ONE «سياستنا» text on all four
// policy pages (shipping, returns, privacy, terms). It promised same-day
// Baghdad delivery, 14-day returns and a reply within one working day for
// shops that had promised none of it, and the launch checklist counted the
// pages as written.
//
// Now a policy page with no text of the merchant's own shows a policy built
// here, per page, from what the shop has actually set: its delivery fees
// (the same engine the checkout charges with, fallback included), cash on
// delivery, the door check when it is switched on, a return window or a
// delivery time only when the merchant entered one, its name and its
// WhatsApp / call number. Nothing absent is guessed and no line carries a
// placeholder: a missing fact drops its sentence. A shop with no number and
// no email asks no shopper to message it (canReachShop): its pages say only
// what the shopper can do without one.
//
// The text is built at render time, so it follows the settings: change a
// delivery fee and the shipping policy says the new fee. A merchant who
// writes their own text keeps it verbatim. The copy the platform once
// seeded (RETIRED_POLICY_*) counts as "no text of the merchant's own", so
// stores that still carry it show the built policy without touching their
// stored data.
//
// Review: the merchant accepts the built policy in the store editor, which
// stamps the section's `reviewed_at`. The launch checklist counts a policy
// page as done only when it shows the merchant's own text or one they
// accepted (`policyReviewState`).
// =====================================================================

import { deliveryCharge, resolveShippingRate, type DeliveryCharge } from "./delivery";
import { formatHours } from "./format-hours";
import { IRAQ_GOVERNORATES, type GovernorateCode } from "./governorates";
import { formatIraqiPhoneDisplay, internationalPhoneDigits, normalizeIraqiMobile } from "./phone";
import {
  changeAtConfirmLine,
  deliveryTimes,
  doorCheckOn,
  groupGovernorates,
  returnWindowDays,
  shopChannels,
  withRestLast,
} from "./service-promises";
import { formatIqdNumber } from "./utils";
import type { I18nString, LocaleCode, PageConfig, StoreCommerceConfig } from "./types/store-config-v2";

export type PolicyKind = "shipping" | "returns" | "privacy" | "terms";

const PAGE_KIND: Readonly<Record<string, PolicyKind>> = {
  policy_shipping: "shipping",
  policy_returns: "returns",
  policy_privacy: "privacy",
  policy_terms: "terms",
};

/** The policy a page holds, or null for any other page (about, contact…). */
export function policyKindForPage(pageId: string | null | undefined): PolicyKind | null {
  return pageId ? (PAGE_KIND[pageId] ?? null) : null;
}

/* ─────────────────────────────────────────────────────────────────── */
/* Text the platform shipped, not the merchant                         */
/* ─────────────────────────────────────────────────────────────────── */

/** The one heading every policy page was seeded with. */
export const RETIRED_POLICY_HEADINGS: readonly string[] = ["سياستنا", "Our policy"];

/** The one body every policy page was seeded with (Arabic and English),
 *  exactly as stored. It promised what the shop never set. */
export const RETIRED_POLICY_BODIES: readonly string[] = [
  "## نظرة عامة\n\nنوصّل في كل العراق بنظام الدفع عند الاستلام مع فحص مجاني عند الوصول.\n\n## ماذا يشمل ذلك\n\n- فحص مجاني عند التسليم\n- شحن بنفس اليوم داخل بغداد\n- **إرجاع خلال 14 يوماً** للمنتجات غير المفتوحة\n- الدفع عند الاستلام في كل المحافظات\n\n## كيف تتواصل معنا\n\nنحن متواجدون عبر واتساب أو صفحة التواصل — نردّ خلال يوم عمل واحد.",
  "## Overview\n\nWe deliver across Iraq with cash on delivery and a free inspection on arrival.\n\n## What's included\n\n- Free inspection on delivery\n- Same-day Baghdad shipping\n- **14-day returns** on unopened items\n- Cash on delivery across every governorate\n\n## How to contact us\n\nReach out on WhatsApp or via the contact page — we reply within one business day.",
];

const RETIRED = new Set([...RETIRED_POLICY_HEADINGS, ...RETIRED_POLICY_BODIES].map(normalizeText));

function normalizeText(value: string): string {
  return value.replace(/\r\n/g, "\n").trim();
}

/** Empty, or copy the platform shipped: nothing the merchant wrote. */
export function isShippedPolicyText(value: unknown): boolean {
  if (typeof value !== "string") return true;
  const text = normalizeText(value);
  return text === "" || RETIRED.has(text);
}

const LOCALE_CHAIN: Record<LocaleCode, readonly LocaleCode[]> = {
  ar: ["ar", "en"],
  ku: ["ku", "ar", "en"],
  en: ["en", "ar"],
};

function i18nRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

/**
 * The merchant's own text for `locale`, walking the usual fallback chain
 * (ku → ar → en) with shipped copy treated as empty — so a store whose
 * English still holds the seeded text but whose Arabic the merchant wrote
 * shows the merchant's words, not a policy they never wrote. "" when the
 * merchant has written nothing.
 */
export function merchantPolicyText(value: I18nString | undefined, locale: LocaleCode): string {
  const record = i18nRecord(value);
  if (!record) return "";
  for (const loc of LOCALE_CHAIN[locale]) {
    const text = record[loc];
    if (!isShippedPolicyText(text)) return String(text);
  }
  return "";
}

/** True when any language of the field holds text the merchant wrote. */
export function hasMerchantPolicyText(value: unknown): boolean {
  const record = i18nRecord(value);
  if (!record) return false;
  return Object.values(record).some((text) => !isShippedPolicyText(text));
}

/**
 * Where a policy section stands:
 * - "own": its body holds the merchant's own text;
 * - "accepted": it shows the built policy and the merchant accepted it;
 * - "pending": it shows the built policy and nobody has read it yet.
 */
export type PolicyReview = "own" | "accepted" | "pending";

export function policyReviewState(base: unknown): PolicyReview {
  const props = i18nRecord(base);
  if (!props) return "pending";
  if (hasMerchantPolicyText(props.body_md_i18n)) return "own";
  const reviewed = props.reviewed_at;
  return typeof reviewed === "string" && !Number.isNaN(Date.parse(reviewed)) ? "accepted" : "pending";
}

/**
 * A policy page as shoppers see it. A builder policy page with no sections
 * shows the policy built from the shop's settings (one policy_content with
 * no text of the merchant's, which builds), never a blank page. Any other
 * page, and a policy page that has sections, comes back as it is: hidden
 * sections stay hidden, and store health says such a page shows nothing.
 *
 * The live store and the editor preview read a policy page through this,
 * and store health reads an empty one as a built policy nobody has read
 * yet, so the merchant sees, reviews and publishes what shoppers see.
 */
export function withBuiltPolicy(page: PageConfig): PageConfig {
  if (policyKindForPage(page.page_id) === null) return page;
  if (Array.isArray(page.sections) && page.sections.length > 0) return page;
  return {
    ...page,
    sections: [
      {
        id: `${page.page_id}-built`,
        type: "policy_content",
        enabled: true,
        // The section's schema requires both text fields; empty, they hold
        // nothing of the merchant's, so the section shows the built policy.
        base: { heading_i18n: {}, body_md_i18n: {} },
      },
    ],
  };
}

/* ─────────────────────────────────────────────────────────────────── */
/* Facts                                                               */
/* ─────────────────────────────────────────────────────────────────── */

/** What a built policy may say. Callers resolve the numbers the way the
 *  storefront shows them (the WhatsApp and call helpers in sections). */
export interface PolicyFacts {
  /** The name the store shows. "" → the text speaks as «احنا» / "we". */
  shopName: string;
  commerce: Pick<StoreCommerceConfig, "shipping" | "returns_policy" | "delivery_promise" | "road_now" | "socials"> | null | undefined;
  /** The WhatsApp number the store shows, or null. */
  whatsapp: string | null;
  /** The number shoppers can call, or null. */
  phone: string | null;
}

export interface PolicyPage {
  heading: string;
  body_md: string;
}

/* ─────────────────────────────────────────────────────────────────── */
/* Fees and delivery times, as the checkout applies them               */
/* ─────────────────────────────────────────────────────────────────── */


/* ─────────────────────────────────────────────────────────────────── */
/* Voices                                                              */
/* ─────────────────────────────────────────────────────────────────── */

interface Contact {
  /** Display form, already isolated for the reading direction. */
  waText: string;
  waHref: string;
  phoneText: string;
  phoneHref: string;
}

interface Voice {
  headings: Record<PolicyKind, string>;
  money: (iqd: number) => string;
  governorate: (code: GovernorateCode) => string;
  list: (names: string[]) => string;
  rest: string;
  isolate: (text: string) => string;
  fees: {
    title: string;
    allFree: string;
    allFlat: (fee: string) => string;
    allFlatFreeFrom: (fee: string, from: string) => string;
    line: (names: string, fee: string) => string;
    lineFree: (names: string) => string;
    lineFreeFrom: (names: string, fee: string, from: string) => string;
    note: string;
  };
  eta: {
    title: string;
    all: (time: string) => string;
    line: (names: string, time: string) => string;
    baghdad: string;
    outsideBaghdad: string;
  };
  shipping: {
    whereTitle: string;
    where: string;
    payTitle: string;
    pay: string;
    inspect: string;
    afterTitle: string;
    after: string;
    askTitle: string;
  };
  returns: {
    windowTitle: string;
    window: (days: string) => string;
    inspectTitle: string;
    inspect: string;
    problemTitle: string;
    problem: string;
  };
  privacy: {
    collectTitle: string;
    collect: (shop: string | null) => string;
    items: readonly string[];
    unfinishedTitle: string;
    unfinished: string;
    whyTitle: string;
    why: string;
    whoTitle: string;
    who: (shop: string | null) => string;
    deviceTitle: string;
    device: string;
    adsTitle: string;
    ads: string;
    rightsTitle: string;
    rights: string;
  };
  /** Changing or cancelling an order before it leaves (changeSection). */
  change: {
    title: string;
    /** The shop has a number or an email: message it. */
    ask: string;
    /** It has neither: when the shop contacts the shopper to confirm the
     *  order, as every policy promises (changeAtConfirmLine). */
    atConfirm: string;
  };
  terms: {
    whoTitle: string;
    who: (shop: string | null) => string;
    pricesTitle: string;
    prices: string;
    confirmTitle: string;
    confirm: string;
    payTitle: string;
    pay: string;
    moreTitle: string;
    more: string;
    contactTitle: string;
  };
  contact: {
    waAndCall: (c: Contact) => string;
    waThenCall: (c: Contact) => string;
    waOnly: (c: Contact) => string;
    callOnly: (c: Contact) => string;
    email: (address: string) => string;
    /** No number: the email is the one way. */
    emailOnly: (address: string) => string;
  };
}

/** Left-to-right isolate: a phone number inside an Arabic sentence keeps
 *  its digit order («0780 230 1677», not «1677 230 0780»). */
const ltr = (text: string): string => `⁦${text}⁩`;

const AR: Voice = {
  headings: {
    shipping: "الشحن والتوصيل",
    returns: "سياسة الإرجاع",
    privacy: "سياسة الخصوصية",
    terms: "الشروط والأحكام",
  },
  money: (iqd) => `${formatIqdNumber(iqd)} د.ع`,
  governorate: (code) => IRAQ_GOVERNORATES.find((g) => g.code === code)?.name ?? code,
  list: (names) => names.join("، "),
  rest: "باقي المحافظات",
  isolate: ltr,
  fees: {
    title: "شكد أجرة التوصيل",
    allFree: "التوصيل مجاني لكل المحافظات.",
    allFlat: (fee) => `أجرة التوصيل ${fee} لكل المحافظات.`,
    allFlatFreeFrom: (fee, from) => `أجرة التوصيل ${fee} لكل المحافظات، ويصير التوصيل مجاني إذا مجموع طلبك ${from} أو أكثر.`,
    line: (names, fee) => `- ${names}: ${fee}`,
    lineFree: (names) => `- ${names}: مجاني`,
    lineFreeFrom: (names, fee, from) => `- ${names}: ${fee}، ومجاني إذا مجموع طلبك ${from} أو أكثر`,
    note: "تطلعلك أجرة التوصيل بالسلة قبل ما تأكد طلبك.",
  },
  eta: {
    title: "شكد ياخذ التوصيل",
    all: (time) => `يوصلك الطلب خلال ${time}.`,
    line: (names, time) => `- ${names}: خلال ${time}`,
    baghdad: "بغداد",
    outsideBaghdad: "المحافظات غير بغداد",
  },
  shipping: {
    whereTitle: "وين نوصّل",
    where: "نوصّل لباب بيتك بكل محافظات العراق.",
    payTitle: "الدفع",
    pay: "تدفع نقداً للمندوب لما يوصلك الطلب، وما تدفع شي قبلها. المبلغ هو سعر المنتجات ويا أجرة التوصيل.",
    inspect: "تكدر تفتح الطلب وتشيّك عليه قبل ما تدفع.",
    afterTitle: "بعد ما تطلب",
    after: "راح نتواصل وياك على رقمك حتى نأكد الطلب والعنوان، وبعدها نسلّمه للمندوب. تكدر تتابع طلبك من صفحة [تتبّع الطلب](/track).",
    askTitle: "عندك سؤال؟",
  },
  returns: {
    windowTitle: "مدة الإرجاع",
    window: (days) => `تكدر ترجّع طلبك خلال ${days} من يوم ما يوصلك.`,
    inspectTitle: "شيّك قبل ما تدفع",
    inspect: "تكدر تفتح الطلب وتشيّك عليه قبل ما تدفع للمندوب.",
    problemTitle: "إذا عندك مشكلة بطلبك",
    problem: "إذا وصلك طلب بيه مشكلة أو مو مثل ما طلبت، راسلنا ويا رقم الطلب وصورة للمشكلة إذا تكدر، ونتفاهم وياك على الحل.",
  },
  privacy: {
    collectTitle: "شنو المعلومات اللي ناخذها",
    collect: (shop) => `لما تطلب من ${shop ?? "متجرنا"}، ناخذ بس اللي نحتاجه حتى يوصلك طلبك:`,
    items: ["اسمك ورقم موبايلك", "محافظتك وعنوانك", "ملاحظاتك على الطلب، إذا كتبت شي"],
    unfinishedTitle: "إذا ما كمّلت طلبك",
    unfinished:
      "لما تكتب رقمك بصفحة الطلب، نحفظه ويا الاسم والعنوان اللي كتبتهم والمنتجات اللي بسلتك، حتى إذا ما كمّلت الطلب نكدر نتواصل وياك ونساعدك تكمّله.",
    whyTitle: "ليش نحتاجها",
    why: "حتى نأكد طلبك وياك، ونوصّله لباب بيتك، ونتواصل وياك بخصوصه.",
    whoTitle: "منو يشوفها",
    who: (shop) =>
      `يشوفها فريق ${shop ?? "المتجر"}، وشركة التوصيل تشوف بس اللي تحتاجه حتى توصّل طلبك. وإذا راسلناك على واتساب بخصوص طلبك، اسمك ورقمك وتفاصيل طلبك تمر من خلال واتساب وخدمة الرسايل اللي نستعملها. ومعلوماتك محفوظة على المنصة اللي يشتغل بيها متجرنا.`,
    deviceTitle: "على جهازك",
    device: "بعد ما تطلب، متصفحك يحفظ اسمك ورقمك وعنوانك على هذا الجهاز لمدة 6 شهور، حتى تنعبى وحدها بطلبك الجاي. تكدر تمسحها من صفحة الطلب وكت ما تريد.",
    adsTitle: "الإعلانات",
    ads: "ممكن نستعمل أدوات من منصات الإعلانات، مثل ميتا وتيك توك. وإذا نستعملها، هاي الأدوات تشوف الصفحات اللي تفتحها بمتجرنا، ولما تطلب ندزّلها تفاصيل طلبك ويا معلومات تواصلك ومحافظتك مشفّرة، ومعلومات جهازك ومتصفحك، حتى تقيس إعلاناتنا وتعرضها للناس اللي ممكن يهمهم متجرنا.",
    rightsTitle: "تريد تعرف أو تمسح معلوماتك؟",
    rights: "بس احجي ويانا.",
  },
  change: {
    title: "تغيير أو إلغاء الطلب",
    ask: "تريد تغيّر شي بطلبك أو تلغيه؟ راسلنا بأسرع وقت، قبل ما يطلع ويا المندوب.",
    atConfirm: changeAtConfirmLine("ar"),
  },
  terms: {
    whoTitle: "منو احنا",
    who: (shop) =>
      shop
        ? `${shop} متجر أونلاين بالعراق. لما تطلب من هذا الموقع، طلبك يكون من ${shop} مباشرة.`
        : "احنا متجر أونلاين بالعراق، ولما تطلب من هذا الموقع طلبك يكون منّا مباشرة.",
    pricesTitle: "الأسعار",
    prices: "كل الأسعار بالدينار العراقي، وأجرة التوصيل تطلعلك بالسلة قبل ما تأكد طلبك.",
    confirmTitle: "تأكيد الطلب",
    confirm: "بعد ما تطلب، نتواصل وياك على رقمك حتى نأكد الطلب والعنوان قبل ما يطلع.",
    payTitle: "الدفع",
    pay: "تدفع نقداً للمندوب لما يوصلك الطلب: سعر المنتجات ويا أجرة التوصيل.",
    moreTitle: "التوصيل والإرجاع",
    more: "كل التفاصيل بصفحة [الشحن والتوصيل](/policies/shipping) وصفحة [سياسة الإرجاع](/policies/returns).",
    contactTitle: "تواصل ويانا",
  },
  contact: {
    waAndCall: (c) => `راسلنا [واتساب](${c.waHref}) أو اتصل بينا على [${c.phoneText}](${c.phoneHref}).`,
    waThenCall: (c) => `راسلنا [واتساب](${c.waHref}) على ${c.waText}، أو اتصل بينا على [${c.phoneText}](${c.phoneHref}).`,
    waOnly: (c) => `راسلنا [واتساب](${c.waHref}) على ${c.waText}.`,
    callOnly: (c) => `اتصل بينا على [${c.phoneText}](${c.phoneHref}).`,
    email: (address) => `وإذا تحب الإيميل: [${address}](mailto:${address}).`,
    emailOnly: (address) => `راسلنا على الإيميل: [${address}](mailto:${address}).`,
  },
};

const EN: Voice = {
  headings: {
    shipping: "Shipping & delivery",
    returns: "Returns policy",
    privacy: "Privacy policy",
    terms: "Terms & conditions",
  },
  money: (iqd) => `${formatIqdNumber(iqd)} IQD`,
  governorate: (code) => IRAQ_GOVERNORATES.find((g) => g.code === code)?.name_en ?? code,
  list: (names) => names.join(", "),
  rest: "Other governorates",
  isolate: (text) => text,
  fees: {
    title: "Delivery fees",
    allFree: "Delivery is free to every governorate.",
    allFlat: (fee) => `Delivery costs ${fee} to every governorate.`,
    allFlatFreeFrom: (fee, from) => `Delivery costs ${fee} to every governorate, and it is free when your order comes to ${from} or more.`,
    line: (names, fee) => `- ${names}: ${fee}`,
    lineFree: (names) => `- ${names}: free`,
    lineFreeFrom: (names, fee, from) => `- ${names}: ${fee}, free when your order comes to ${from} or more`,
    note: "You see the delivery fee in your cart before you confirm your order.",
  },
  eta: {
    title: "How long delivery takes",
    all: (time) => `Your order arrives within ${time}.`,
    line: (names, time) => `- ${names}: within ${time}`,
    baghdad: "Baghdad",
    outsideBaghdad: "Outside Baghdad",
  },
  shipping: {
    whereTitle: "Where we deliver",
    where: "We deliver to your door in every governorate of Iraq.",
    payTitle: "Payment",
    pay: "You pay the courier in cash when your order arrives, with nothing to pay up front: the price of your items plus the delivery fee.",
    inspect: "You can open your order and check it before you pay.",
    afterTitle: "After you order",
    after: "We contact you on your number to confirm your order and address, then hand it to the courier. You can follow it on the [order tracking](/track) page.",
    askTitle: "Questions?",
  },
  returns: {
    windowTitle: "Return window",
    window: (days) => `You can return your order within ${days} of receiving it.`,
    inspectTitle: "Check before you pay",
    inspect: "You can open your order and check it before you pay the courier.",
    problemTitle: "Something wrong with your order?",
    problem: "If your order arrives with a problem or is not what you ordered, message us with your order number, and a photo of the problem if you can, and we will work it out with you.",
  },
  privacy: {
    collectTitle: "What we collect",
    collect: (shop) => `When you order from ${shop ?? "our store"}, we take only what we need to deliver it:`,
    items: ["Your name and mobile number", "Your governorate and address", "Any notes you add to your order"],
    unfinishedTitle: "If you don't finish your order",
    unfinished:
      "When you type your number on the order page, we keep it with the name and address you typed and what is in your cart, so if you don't finish your order we can contact you and help you finish it.",
    whyTitle: "Why we need it",
    why: "To confirm your order with you, deliver it to your door, and contact you about it.",
    whoTitle: "Who sees it",
    who: (shop) =>
      `The ${shop ?? "store"} team sees it, and the delivery company sees only what it needs to deliver your order. If we message you on WhatsApp about your order, your name, number and order details pass through WhatsApp and the messaging service we use. Your details are kept on the platform our store runs on.`,
    deviceTitle: "On your device",
    device: "After you order, your browser keeps your name, number and address on this device for 6 months so your next order fills in by itself. You can clear them on the order page at any time.",
    adsTitle: "Ads",
    ads: "We may use tools from ad platforms, such as Meta and TikTok. If we do, these tools see the pages you open on our store, and when you order we send them your order details, your contact details and governorate in hashed (scrambled) form, and your device and browser details, so they can measure our ads and show them to people who may like our store.",
    rightsTitle: "Want to see or delete your details?",
    rights: "Just tell us.",
  },
  change: {
    title: "Changing or cancelling an order",
    ask: "Want to change or cancel your order? Message us as soon as you can, before it leaves with the courier.",
    atConfirm: changeAtConfirmLine("en"),
  },
  terms: {
    whoTitle: "Who we are",
    who: (shop) =>
      shop
        ? `${shop} is an online store in Iraq. When you order on this site, you order from ${shop} directly.`
        : "We are an online store in Iraq. When you order on this site, you order from us directly.",
    pricesTitle: "Prices",
    prices: "All prices are in Iraqi dinars, and the delivery fee shows in your cart before you confirm your order.",
    confirmTitle: "Confirming your order",
    confirm: "After you order, we contact you on your number to confirm your order and address before it leaves.",
    payTitle: "Payment",
    pay: "You pay the courier in cash when your order arrives: the price of your items plus the delivery fee.",
    moreTitle: "Delivery and returns",
    more: "The details are on the [shipping & delivery](/policies/shipping) and [returns policy](/policies/returns) pages.",
    contactTitle: "Contact us",
  },
  contact: {
    waAndCall: (c) => `Message us on [WhatsApp](${c.waHref}) or call us on [${c.phoneText}](${c.phoneHref}).`,
    waThenCall: (c) => `Message us on [WhatsApp](${c.waHref}) at ${c.waText}, or call us on [${c.phoneText}](${c.phoneHref}).`,
    waOnly: (c) => `Message us on [WhatsApp](${c.waHref}) at ${c.waText}.`,
    callOnly: (c) => `Call us on [${c.phoneText}](${c.phoneHref}).`,
    email: (address) => `Prefer email? Write to [${address}](mailto:${address}).`,
    emailOnly: (address) => `Email us at [${address}](mailto:${address}).`,
  },
};

/** Kurdish stores read the Arabic policy, as every template text falls back. */
function voiceFor(locale: LocaleCode): Voice {
  return locale === "en" ? EN : AR;
}

/* ─────────────────────────────────────────────────────────────────── */
/* Building blocks                                                     */
/* ─────────────────────────────────────────────────────────────────── */

/** A shop name safe inside a markdown sentence: no emphasis or link
 *  syntax, one line. Null when there is no name to say. */
function shopNameOf(facts: PolicyFacts): string | null {
  const name = facts.shopName.replace(/[*[\]()#]/g, "").replace(/\s+/g, " ").trim();
  return name === "" ? null : name;
}

/** A number is read as one word, so the spaces between its groups never
 *  break a line («0780 123» with «4567» under it). */
const oneWord = (number: string): string => number.replace(/\s/g, "\u00a0");

function phoneParts(raw: string): { text: string; tel: string; wa: string } {
  const local = normalizeIraqiMobile(raw);
  if (local) {
    return { text: oneWord(formatIraqiPhoneDisplay(local)), tel: local, wa: `964${local.slice(1)}` };
  }
  // A landline or foreign number, linked by the rule the footer dials it
  // with: a local `01 555 1234` is `+96415551234`, never `+015551234`.
  const digits = internationalPhoneDigits(raw);
  return { text: oneWord(raw.trim()), tel: `+${digits}`, wa: digits };
}

function samePhone(a: string, b: string): boolean {
  return phoneParts(a).wa === phoneParts(b).wa;
}

/** How to reach the shop: the numbers it shows and its email
 *  (shopChannels). Null when it has neither (canReachShop): the line
 *  drops, and so does every ask that
 *  needs it (the returns problem, the privacy request, changeSection's
 *  message). A page is never the way: the store's contact page shows its
 *  WhatsApp only with a number (faq_contact_split), and the pre-builder
 *  one is English, with reply times nobody set, so no policy sends a
 *  shopper to /contact. */
function contactLine(facts: PolicyFacts, v: Voice): string | null {
  const { wa, phone, email } = shopChannels(facts);
  let line: string;
  if (wa && phone) {
    const w = phoneParts(wa);
    const p = phoneParts(phone);
    const c: Contact = {
      waText: v.isolate(w.text),
      waHref: `https://wa.me/${w.wa}`,
      phoneText: v.isolate(p.text),
      phoneHref: `tel:${p.tel}`,
    };
    line = samePhone(wa, phone) ? v.contact.waAndCall(c) : v.contact.waThenCall(c);
  } else if (phone) {
    const p = phoneParts(phone);
    line = v.contact.callOnly({ waText: "", waHref: "", phoneText: v.isolate(p.text), phoneHref: `tel:${p.tel}` });
  } else {
    return email ? v.contact.emailOnly(email) : null;
  }
  return email ? `${line} ${v.contact.email(email)}` : line;
}

function section(title: string, ...paragraphs: string[]): string {
  return [`## ${title}`, ...paragraphs].join("\n\n");
}

/** Changing or cancelling an order before it leaves: by messaging the shop
 *  when it can be reached (`contact`), else when the shop contacts the
 *  shopper to confirm the order, which every policy promises
 *  (shipping.after, terms.confirm). */
function changeSection(contact: string | null, v: Voice): string {
  return section(v.change.title, contact ? v.change.ask : v.change.atConfirm);
}

/** The fees as the checkout charges them, governorate by governorate
 *  (deliveryCharge: the cart and the checkout price by the same rule). */
function feesSection(facts: PolicyFacts, v: Voice): string {
  const shipping = facts.commerce?.shipping;
  const charges = IRAQ_GOVERNORATES.map((g) => ({ code: g.code, value: deliveryCharge(shipping, g.code) }));
  const groups = groupGovernorates(charges, (c) => `${c.fee_iqd}:${c.free_from_iqd ?? ""}`);
  const only = groups.length === 1 ? groups[0] : undefined;
  if (only) {
    const { fee_iqd: fee, free_from_iqd: freeFrom } = only.value;
    const line =
      fee === 0
        ? v.fees.allFree
        : freeFrom
          ? v.fees.allFlatFreeFrom(v.money(fee), v.money(freeFrom))
          : v.fees.allFlat(v.money(fee));
    return section(v.fees.title, line, v.fees.note);
  }
  const { listed, rest } = withRestLast(groups, true);
  const line = (names: string, c: DeliveryCharge) =>
    c.fee_iqd === 0
      ? v.fees.lineFree(names)
      : c.free_from_iqd
        ? v.fees.lineFreeFrom(names, v.money(c.fee_iqd), v.money(c.free_from_iqd))
        : v.fees.line(names, v.money(c.fee_iqd));
  const lines = listed.map((g) => line(v.list(g.codes.map(v.governorate)), g.value));
  if (rest) lines.push(line(v.rest, rest.value));
  return section(v.fees.title, lines.join("\n"), v.fees.note);
}

/** Delivery times the merchant entered (deliveryTimes: per-governorate
 *  rates first, then the store-wide promise, rounded up the way every
 *  promise line of the store is). Null when they entered none — no time
 *  is said. */
function etaSection(facts: PolicyFacts, v: Voice, locale: LocaleCode): string | null {
  const times = deliveryTimes(facts.commerce, locale);
  if (!times) return null;
  const time = (hours: number) => formatHours(hours, locale === "en" ? "en" : "ar");
  if (times.from === "rates") {
    if (times.all !== null) return section(v.eta.title, v.eta.all(time(times.all)));
    const lines = times.listed.map((g) => v.eta.line(v.list(g.codes.map(v.governorate)), time(g.value)));
    if (times.rest) lines.push(v.eta.line(v.rest, time(times.rest.value)));
    return section(v.eta.title, lines.join("\n"));
  }
  const lines: string[] = [];
  if (times.baghdad !== null) lines.push(v.eta.line(v.eta.baghdad, time(times.baghdad)));
  if (times.provinces !== null) {
    lines.push(v.eta.line(times.baghdad !== null ? v.rest : v.eta.outsideBaghdad, time(times.provinces)));
  }
  return section(v.eta.title, lines.join("\n"));
}

/** True when the returns page can name a return window: the shop set one. */
export function hasReturnWindow(facts: PolicyFacts): boolean {
  return returnWindowDays(facts.commerce) !== null;
}

/** True when the shipping page states the platform's flat fee for some
 *  governorate: the shop set no fee there (neither its own rate nor a
 *  default rate), so that is the fee the checkout charges (deliveryCharge). */
export function usesPlatformDeliveryFee(facts: PolicyFacts): boolean {
  const shipping = facts.commerce?.shipping;
  return IRAQ_GOVERNORATES.some((g) => resolveShippingRate(shipping, g.code) === null);
}

/* ─────────────────────────────────────────────────────────────────── */
/* Pages                                                               */
/* ─────────────────────────────────────────────────────────────────── */

function shippingBody(facts: PolicyFacts, v: Voice, locale: LocaleCode): string {
  const pay = doorCheckOn(facts.commerce) ? [v.shipping.pay, v.shipping.inspect] : [v.shipping.pay];
  const eta = etaSection(facts, v, locale);
  const contact = contactLine(facts, v);
  return [
    section(v.shipping.whereTitle, v.shipping.where),
    feesSection(facts, v),
    ...(eta ? [eta] : []),
    section(v.shipping.payTitle, ...pay),
    section(v.shipping.afterTitle, v.shipping.after),
    ...(contact ? [section(v.shipping.askTitle, contact)] : []),
  ].join("\n\n");
}

function returnsBody(facts: PolicyFacts, v: Voice, locale: LocaleCode): string {
  const days = returnWindowDays(facts.commerce);
  const contact = contactLine(facts, v);
  return [
    ...(days !== null ? [section(v.returns.windowTitle, v.returns.window(formatHours(days * 24, locale === "en" ? "en" : "ar")))] : []),
    ...(doorCheckOn(facts.commerce) ? [section(v.returns.inspectTitle, v.returns.inspect)] : []),
    // A problem with a delivered order is raised on the shop's number or
    // email. With neither, the page says what the shopper can still do.
    contact ? section(v.returns.problemTitle, v.returns.problem, contact) : changeSection(null, v),
  ].join("\n\n");
}

/**
 * What happens to a shopper's details on every store of the platform, so
 * the page never says less than the store does:
 * - the checkout keeps a half-filled order's number, name, address and
 *   cart before any order (api/cart/abandoned) for the shop to follow up;
 * - order messages may go out on WhatsApp, through the messaging service
 *   the platform sends with;
 * - a shop that runs ad pixels sends the order, hashed contact details and
 *   browser details to the ad platforms (pixels and the Conversions API).
 * The last two depend on the shop, so they are said as what may happen.
 * A request to see or delete the details is made on the shop's number or
 * email; with neither, the page offers none.
 */
function privacyBody(facts: PolicyFacts, v: Voice): string {
  const shop = shopNameOf(facts);
  const contact = contactLine(facts, v);
  return [
    section(v.privacy.collectTitle, v.privacy.collect(shop), v.privacy.items.map((item) => `- ${item}`).join("\n")),
    section(v.privacy.unfinishedTitle, v.privacy.unfinished),
    section(v.privacy.whyTitle, v.privacy.why),
    section(v.privacy.whoTitle, v.privacy.who(shop)),
    section(v.privacy.deviceTitle, v.privacy.device),
    section(v.privacy.adsTitle, v.privacy.ads),
    ...(contact ? [section(v.privacy.rightsTitle, `${v.privacy.rights} ${contact}`)] : []),
  ].join("\n\n");
}

function termsBody(facts: PolicyFacts, v: Voice): string {
  const shop = shopNameOf(facts);
  const contact = contactLine(facts, v);
  return [
    section(v.terms.whoTitle, v.terms.who(shop)),
    section(v.terms.pricesTitle, v.terms.prices),
    section(v.terms.confirmTitle, v.terms.confirm),
    section(v.terms.payTitle, v.terms.pay),
    changeSection(contact, v),
    section(v.terms.moreTitle, v.terms.more),
    ...(contact ? [section(v.terms.contactTitle, contact)] : []),
  ].join("\n\n");
}

/** Stands where the shop's name does while a page is put in the shop's voice. */
const NAME = "\ue000";

/** The policy page for `kind`, in `locale`, from the shop's settings. `say`:
 *  how the shop says the app's lines (./voice), which never touches its name. */
export function buildPolicyPage(kind: PolicyKind, facts: PolicyFacts, locale: LocaleCode, say?: (line: string) => string): PolicyPage {
  if (say) {
    const name = shopNameOf(facts);
    const page = buildPolicyPage(kind, { ...facts, shopName: name ? NAME : "" }, locale);
    const said = (text: string) => say(text).replaceAll(NAME, () => name ?? "");
    return { heading: said(page.heading), body_md: said(page.body_md) };
  }
  const v = voiceFor(locale);
  const body =
    kind === "shipping"
      ? shippingBody(facts, v, locale)
      : kind === "returns"
        ? returnsBody(facts, v, locale)
        : kind === "privacy"
          ? privacyBody(facts, v)
          : termsBody(facts, v);
  return { heading: v.headings[kind], body_md: body };
}

/** The built policy in every language a store can show, for the editor to
 *  copy into the fields when the merchant chooses to write their own. */
export function buildPolicyI18n(kind: PolicyKind, facts: PolicyFacts, locales: readonly LocaleCode[]): { heading_i18n: I18nString; body_md_i18n: I18nString } {
  const heading_i18n: I18nString = {};
  const body_md_i18n: I18nString = {};
  for (const locale of locales) {
    // Kurdish reads the Arabic policy through the fallback chain; copying
    // Arabic into the Kurdish field would freeze that fallback as "Kurdish".
    if (locale === "ku") continue;
    const page = buildPolicyPage(kind, facts, locale);
    heading_i18n[locale] = page.heading;
    body_md_i18n[locale] = page.body_md;
  }
  return { heading_i18n, body_md_i18n };
}
