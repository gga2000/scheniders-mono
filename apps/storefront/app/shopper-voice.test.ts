// The storefront's own pages (404, error, a paused store) and the checkout's
// server messages talk to the shopper in the short Iraqi voice the section
// chrome uses: «ما كدرنا… جرّب مرة ثانية», «مو موجودة», «هسه». The formal
// wording they replaced («حاول مرة أخرى», «يرجى», «تعذّر», «غير متاح»)
// must not creep back in. The order, cart and tracking forms say the same
// in their fields and buttons: «رقم الموبايل», «اختار», «اكتب», «استعمل»,
// «ضيف», «مثل:», «ماكو شي بسلتك», «انطبق الكود». The one exception is the
// cart button, «أضف للسلة», one name for that action everywhere
// (COPY_ACTIONS.addToCart). The review form on the product page speaks it
// too: «ضيف صور», «تكدر تضيف لحد 4 صور بس», «دز التقييم», «تقييمك يطلع
// هنا بعد ما نوافق عليه», «كون أول واحد يقيّم». So do the pages a store
// fills by itself while the merchant left them empty, in the words their
// sections are seeded with: the cart and the sticky bar («ماكو شي بسلتك.»,
// «شيل», «كمّل طلبك», «قطعتين», «تدفع نقداً للمندوب، وما تدفع شي قبلها.»),
// the contact and FAQ questions, asked the way the templates ask them
// («أكدر أدفع عند الاستلام؟», «إي، …», «عندك سؤال؟», «شنو سياسة
// الإرجاع؟»), the thank-you page («استعمل رمزي») and the order tracker
// («طلبك موقّف هسه»).

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { PageId } from "@scheniders/shared";
import { saidToHer } from "@scheniders/shared/to-her";
import cartLineItems from "@scheniders/sections/cart_line_items";
import cartSummary from "@scheniders/sections/cart_summary";
import { withDefaultSections } from "@scheniders/sections/default-pages";
import stickyCtaBar from "@scheniders/sections/sticky_cta_bar";

const appRoot = join(__dirname, "..");

const FILES = [
  "app/error.tsx",
  "app/global-error.tsx",
  "app/not-found.tsx",
  "app/s/[tenant]/not-found.tsx",
  "app/s/[tenant]/layout.tsx",
  "app/actions/checkout.ts",
  "app/api/checkout/orders/route.ts",
  "app/api/newsletter/route.ts",
  "lib/tenant-order-gate.ts",
  "lib/coupon-limits.ts",
  // The shopper's own order page.
  "components/order-page/strings.ts",
  // The baskets sent as a link.
  "components/baskets/strings.ts",
  "components/baskets/group-strings.ts",
  // The last order made again.
  "components/reorder/strings.ts",
  "components/storefront/AddressForm.tsx",
] as const;

/** The sections a shopper fills in to order, sign up and track, by their
 *  source under packages/sections/src. */
const FORMS = [
  // Also every word of the bill in the cart and at the checkout.
  "cart_checkout.strings.ts",
  "cart_line_items.client.tsx",
  "cart_summary.tsx",
  "sticky_cta_bar.strings.ts",
  // The piece counts the cart, the sticky bar and the tracker print.
  "helpers/format.ts",
  "helpers/road-notice.tsx",
  // The one address box and the short order pages that use it.
  "helpers/address-strings.ts",
  "helpers/recipient-fields.tsx",
  "helpers/order-button.tsx",
  // The basket several people fill.
  "group-basket/strings.ts",
  "checkout_form.client.tsx",
  "checkout_form/order-bar.client.tsx",
  "pdp_direct_order.client.tsx",
  "pdp_express/strings.ts",
  "order_tracker.strings.ts",
  "order_tracker_open_page.client.tsx",
  "track_order_lookup.client.tsx",
  "newsletter_inline.client.tsx",
  "order_confirmation_call_card.client.tsx",
  "order_confirmation_self_confirm.client.tsx",
  // The after-order offer: its fixed lines and its default words.
  "post_purchase_offer.tsx",
  "post_purchase_offer.client.tsx",
  "post_purchase_offer/deal-strings.ts",
  "post_purchase_offer/deal-copy.ts",
  "product_reviews.client.tsx",
  // The parts that help a shopper find a product and ask about it.
  "helpers/finding-strings.ts",
  "site_header.drawer.tsx",
  "helpers/live-results.tsx",
  "search_results_grid.client.tsx",
  "ad_products.tsx",
  "seen_lately.tsx",
  "product_questions.tsx",
  // The return-window label of the checkout's pills and the order box.
  "helpers/promise-settings.ts",
  // The sections the contact, FAQ and thank-you pages are filled with.
  "faq_contact_split.tsx",
  "faq_accordion.tsx",
  "order_confirmation.tsx",
] as const;

const sectionsRoot = join(appRoot, "..", "..", "packages", "sections", "src");

/** The shared rules whose lines a shopper reads, by their source under
 *  packages/shared/src: the order tracker's status lines. */
const SHARED = ["order-status.ts"] as const;

const sharedRoot = join(appRoot, "..", "..", "packages", "shared", "src");

/** The pages a store fills with sections by itself while they are empty
 *  (withDefaultSections). */
const FILLED_PAGES: readonly PageId[] = ["cart", "checkout", "checkout_success", "contact", "faq", "track"];

const FORMAL: { pattern: RegExp; say: string }[] = [
  { pattern: /حاول|المحاولة/, say: "جرّب" },
  { pattern: /مرة أخرى/, say: "مرة ثانية" },
  { pattern: /يرجى|الرجاء|عذراً/, say: "the plain ask" },
  { pattern: /تعذّر|تعذر/, say: "ما كدرنا" },
  { pattern: /جارٍ|جاري/, say: "دا …" },
  { pattern: /غير (?:موجود|متاح|صالح|صحيح|نشط|متوفر)/, say: "مو … / ما بقى" },
  { pattern: /حدث خطأ|فشل/, say: "صار خطأ / ما كدرنا" },
  { pattern: /قدرنا/, say: "كدرنا, spelt with ك" },
  { pattern: /حالياً|لاحقاً|مؤقتاً/, say: "هسه / بعدين / شوية" },
];

/** What a form's fields and buttons said beside the Iraqi lines. */
const FORM_WORDING: { pattern: RegExp; say: string }[] = [
  { pattern: /الهاتف/, say: "رقم الموبايل" },
  { pattern: /(?<![ء-ي])اختر(?![ء-ي])/, say: "اختار" },
  { pattern: /ستخدم/, say: "استعمل / تستعمل" },
  { pattern: /(?<![ء-ي])أضف(?![ء-ي])(?! للسلة| إلى السلة)/, say: "ضيف" },
  { pattern: /مثال/, say: "مثل:" },
  { pattern: /(?<![ء-ي])أدخل/, say: "اكتب" },
  { pattern: /فارغ/, say: "ماكو شي …" },
  { pattern: /تم تطبيق/, say: "انطبق" },
  { pattern: /يمكن/, say: "تكدر" },
  { pattern: /متاح/, say: "the plain statement (تدفع نقداً …)" },
  { pattern: /مسبق/, say: "ما تدفع شي قبلها" },
  { pattern: /متابعة|(?<![ء-ي])تابع(?![ء-ي])/, say: "كمّل" },
  { pattern: /(?<![ء-ي])نعم(?![ء-ي])/, say: "إي" },
  { pattern: /(?<![ء-ي])ما هي(?![ء-ي])/, say: "شنو" },
  { pattern: /(?<![ء-ي])هل(?![ء-ي])/, say: "the question as said (أكدر …؟ / شكد …؟)" },
  { pattern: /تستغرق/, say: "شكد يطول" },
  { pattern: /استفسار/, say: "سؤال" },
  { pattern: /(?<![ء-ي])التواصل(?![ء-ي])/, say: "راسلنا / تواصل ويانا" },
  { pattern: /كحد أقصى/, say: "لحد … بس" },
  { pattern: /(?<![ء-ي])إرسال/, say: "دز" },
  { pattern: /(?<![ء-ي])إزالة/, say: "شيل" },
  { pattern: /قيد المراجعة/, say: "يطلع بعد ما نوافق عليه" },
  { pattern: /(?<![ء-ي])كن(?![ء-ي])/, say: "كون" },
  { pattern: /[ء-ي]تان(?![ء-ي])/, say: "the dual with ين (صورتين)" },
  { pattern: /عنصر|عناصر/, say: "قطعة / قطع" },
];

/** The sections whose defaults a new store's cart page is seeded with. */
const SEEDED_CART = [cartLineItems, cartSummary, stickyCtaBar] as const;

/** Every Arabic string inside a section's default props. */
function arabicValues(value: unknown): string[] {
  if (typeof value === "string") return /[ء-ي]/.test(value) ? [value] : [];
  if (Array.isArray(value)) return value.flatMap(arabicValues);
  if (typeof value === "object" && value !== null) return Object.values(value).flatMap(arabicValues);
  return [];
}

/** The Arabic string literals of a source file, comments left out. */
function arabicLiterals(source: string): string[] {
  const code = source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .filter((line) => !line.trim().startsWith("//"))
    .join("\n");
  const literals = code.match(/"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`|>[^<>{}]*</g) ?? [];
  return literals.filter((text) => /[ء-ي]/.test(text));
}

describe("the storefront's own pages speak the shopper's voice", () => {
  for (const file of FILES) {
    it(`${file} has no formal wording left`, () => {
      const literals = arabicLiterals(readFileSync(join(appRoot, file), "utf8"));
      expect(literals.length, `${file} shows the shopper no Arabic?`).toBeGreaterThan(0);
      for (const text of literals) {
        for (const { pattern, say } of FORMAL) {
          expect(pattern.test(text), `${file}: ${text.trim()} — say ${say}`).toBe(false);
        }
      }
    });
  }
});

describe("the order, cart and tracking forms speak the same voice", () => {
  for (const file of FORMS) {
    it(`${file} has no formal wording left`, () => {
      const literals = arabicLiterals(readFileSync(join(sectionsRoot, file), "utf8"));
      expect(literals.length, `${file} shows the shopper no Arabic?`).toBeGreaterThan(0);
      for (const text of literals) {
        for (const { pattern, say } of [...FORMAL, ...FORM_WORDING]) {
          expect(pattern.test(text), `${file}: ${text.trim()} — say ${say}`).toBe(false);
        }
      }
    });
  }

  for (const file of SHARED) {
    it(`shared/${file} has no formal wording left`, () => {
      const literals = arabicLiterals(readFileSync(join(sharedRoot, file), "utf8"));
      expect(literals.length, `${file} shows the shopper no Arabic?`).toBeGreaterThan(0);
      for (const text of literals) {
        for (const { pattern, say } of [...FORMAL, ...FORM_WORDING]) {
          expect(pattern.test(text), `${file}: ${text.trim()} — say ${say}`).toBe(false);
        }
      }
    });
  }
});

describe("the pages a store fills by itself speak it too", () => {
  for (const pageId of FILLED_PAGES) {
    it(`an empty ${pageId} page shows no formal wording`, () => {
      const { sections } = withDefaultSections({ page_id: pageId, sections: [] });
      const texts = sections.flatMap((section) => arabicValues(section.base));
      expect(texts.length, `an empty ${pageId} page shows the shopper no Arabic?`).toBeGreaterThan(0);
      for (const text of texts) {
        for (const { pattern, say } of [...FORMAL, ...FORM_WORDING]) {
          expect(pattern.test(text), `${pageId}: ${text} — say ${say}`).toBe(false);
        }
      }
    });
  }
});

describe("a new store's cart page is seeded in the same voice", () => {
  for (const section of SEEDED_CART) {
    it(`${section.type}'s default words have no formal wording`, () => {
      const texts = arabicValues(section.defaultProps);
      expect(texts.length, `${section.type} seeds no Arabic?`).toBeGreaterThan(0);
      for (const text of texts) {
        for (const { pattern, say } of [...FORMAL, ...FORM_WORDING]) {
          expect(pattern.test(text), `${section.type}: ${text} — say ${say}`).toBe(false);
        }
      }
    });
  }
});

// A shop for women says the same lines to a woman, from a closed list of words
// (@scheniders/shared/to-her). A line with a word that is not on it would come
// out half to a man and half to a woman. That every part of the store speaks
// through the list is checked in components/said-to-her.test.tsx.
describe("a shop for women can say all of it to her", () => {
  const SOURCES = [
    ...FILES.map((file) => [file, join(appRoot, file)] as const),
    ...FORMS.map((file) => [file, join(sectionsRoot, file)] as const),
    ...[...SHARED, "policy-pages.ts", "service-promises.ts"].map((file) => [`shared/${file}`, join(sharedRoot, file)] as const),
  ];

  /** Words whose last «ك» is their own, not the one of "your". */
  const OWN_LETTER = ["ذلك", "تيك", "توك"];

  it.each(SOURCES)("%s has no word for a man left once it is said to a woman", (_, path) => {
    const said = arabicLiterals(readFileSync(path, "utf8")).map(saidToHer).join("\n");
    const left = (said.match(/[ء-ْ]+ك(?![ء-ْ])/g) ?? []).filter((word) => !OWN_LETTER.some((own) => word.endsWith(own)));
    expect(left, "add the word to packages/shared/src/to-her.ts").toEqual([]);
  });
});
