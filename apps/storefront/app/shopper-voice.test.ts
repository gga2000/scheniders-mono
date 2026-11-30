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
// هنا بعد ما نوافق عليه», «كون أول واحد يقيّم».

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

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
] as const;

/** The sections a shopper fills in to order, sign up and track, by their
 *  source under packages/sections/src. */
const FORMS = [
  "cart_checkout.strings.ts",
  "cart_summary.client.tsx",
  "checkout_form.client.tsx",
  "checkout_order_summary.client.tsx",
  "pdp_direct_order.client.tsx",
  "pdp_express/strings.ts",
  "order_tracker.client.tsx",
  "track_order_lookup.client.tsx",
  "newsletter_inline.client.tsx",
  "order_confirmation_call_card.client.tsx",
  "product_reviews.client.tsx",
] as const;

const sectionsRoot = join(appRoot, "..", "..", "packages", "sections", "src");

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
  { pattern: /يمكنك/, say: "تكدر" },
  { pattern: /كحد أقصى/, say: "لحد … بس" },
  { pattern: /(?<![ء-ي])إرسال/, say: "دز" },
  { pattern: /(?<![ء-ي])إزالة/, say: "شيل" },
  { pattern: /قيد المراجعة/, say: "يطلع بعد ما نوافق عليه" },
  { pattern: /(?<![ء-ي])كن(?![ء-ي])/, say: "كون" },
  { pattern: /[ء-ي]تان(?![ء-ي])/, say: "the dual with ين (صورتين)" },
];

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
});
