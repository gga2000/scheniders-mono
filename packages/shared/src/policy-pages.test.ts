import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { computeDeliveryFee } from "./delivery";
import { IRAQ_GOVERNORATES, type GovernorateCode } from "./governorates";
import {
  RETIRED_POLICY_BODIES,
  RETIRED_POLICY_HEADINGS,
  buildPolicyI18n,
  buildPolicyPage,
  hasMerchantPolicyText,
  isShippedPolicyText,
  merchantPolicyText,
  policyKindForPage,
  policyReviewState,
  type PolicyFacts,
  type PolicyKind,
} from "./policy-pages";
import type { GovernorateShippingConfig, LocaleCode } from "./types/store-config-v2";
import { formatIqdNumber } from "./utils";

const KINDS: PolicyKind[] = ["shipping", "returns", "privacy", "terms"];
const LOCALES: LocaleCode[] = ["ar", "en", "ku"];

function facts(over: Partial<PolicyFacts> = {}): PolicyFacts {
  return { shopName: "بيت الحقائب", commerce: null, whatsapp: null, phone: null, ...over };
}

/** Every line a shopper could read, across every page and language. */
function allText(f: PolicyFacts): string[] {
  return KINDS.flatMap((kind) =>
    LOCALES.flatMap((locale) => {
      const page = buildPolicyPage(kind, f, locale);
      return [page.heading, page.body_md];
    }),
  );
}

describe("policyKindForPage", () => {
  it("maps the four policy pages and nothing else", () => {
    expect(policyKindForPage("policy_shipping")).toBe("shipping");
    expect(policyKindForPage("policy_returns")).toBe("returns");
    expect(policyKindForPage("policy_privacy")).toBe("privacy");
    expect(policyKindForPage("policy_terms")).toBe("terms");
    expect(policyKindForPage("about")).toBeNull();
    expect(policyKindForPage("contact")).toBeNull();
    expect(policyKindForPage(undefined)).toBeNull();
  });
});

describe("shipped text is nobody's policy", () => {
  it("treats the seeded heading and body, empty and missing text as shipped", () => {
    for (const text of [...RETIRED_POLICY_HEADINGS, ...RETIRED_POLICY_BODIES]) {
      expect(isShippedPolicyText(text)).toBe(true);
      expect(isShippedPolicyText(`  ${text.replace(/\n/g, "\r\n")}\n`)).toBe(true);
    }
    expect(isShippedPolicyText("")).toBe(true);
    expect(isShippedPolicyText("   ")).toBe(true);
    expect(isShippedPolicyText(undefined)).toBe(true);
    expect(isShippedPolicyText("نرجع المبلغ خلال 3 أيام.")).toBe(false);
  });

  it("walks the language chain past shipped text to the merchant's own", () => {
    const stored = { ar: "نصّي أنا", en: RETIRED_POLICY_BODIES[1] };
    expect(merchantPolicyText(stored, "en")).toBe("نصّي أنا");
    expect(merchantPolicyText(stored, "ku")).toBe("نصّي أنا");
    expect(merchantPolicyText({ ar: RETIRED_POLICY_BODIES[0], en: RETIRED_POLICY_BODIES[1] }, "ar")).toBe("");
    expect(merchantPolicyText({}, "ar")).toBe("");
    expect(hasMerchantPolicyText(stored)).toBe(true);
    expect(hasMerchantPolicyText({ ar: RETIRED_POLICY_BODIES[0] })).toBe(false);
  });

  it("reads the review state from the body and the accept stamp", () => {
    expect(policyReviewState({ body_md_i18n: { ar: "نصّي" } })).toBe("own");
    expect(policyReviewState({ body_md_i18n: { ar: RETIRED_POLICY_BODIES[0] } })).toBe("pending");
    expect(policyReviewState({ body_md_i18n: {}, reviewed_at: "2026-11-29T10:00:00.000Z" })).toBe("accepted");
    expect(policyReviewState({ body_md_i18n: {}, reviewed_at: "soon" })).toBe("pending");
    // A heading of their own does not make the built body theirs.
    expect(policyReviewState({ heading_i18n: { ar: "الشحن" }, body_md_i18n: {} })).toBe("pending");
    expect(policyReviewState(null)).toBe("pending");
  });
});

describe("buildPolicyPage — the shipping page states what checkout charges", () => {
  it("states the platform's flat fee when the shop set no rates (computeDeliveryFee's fallback)", () => {
    const { heading, body_md } = buildPolicyPage("shipping", facts(), "ar");
    expect(heading).toBe("الشحن والتوصيل");
    expect(body_md).toContain("أجرة التوصيل 5,000 د.ع لكل المحافظات، ويصير التوصيل مجاني إذا مجموع طلبك 75,000 د.ع أو أكثر.");
    expect(computeDeliveryFee(74_999, 1)).toBe(5_000);
    expect(computeDeliveryFee(75_000, 1)).toBe(0);
  });

  it("says free everywhere for a free default rate", () => {
    const shipping: GovernorateShippingConfig = { default_rate: { fee_iqd: 0 } };
    const ar = buildPolicyPage("shipping", facts({ commerce: { shipping } }), "ar").body_md;
    const en = buildPolicyPage("shipping", facts({ commerce: { shipping } }), "en").body_md;
    expect(ar).toContain("التوصيل مجاني لكل المحافظات.");
    expect(en).toContain("Delivery is free to every governorate.");
  });

  it("lists governorates with their own fee and the rest after them", () => {
    const shipping: GovernorateShippingConfig = {
      default_rate: { fee_iqd: 6_000, free_threshold_iqd: 100_000 },
      rates: { BG: { fee_iqd: 3_000 } },
    };
    const body = buildPolicyPage("shipping", facts({ commerce: { shipping } }), "ar").body_md;
    expect(body).toContain("- بغداد: 3,000 د.ع");
    expect(body).toContain("- باقي المحافظات: 6,000 د.ع، ومجاني إذا مجموع طلبك 100,000 د.ع أو أكثر");
  });

  it("names every fee checkout would charge, for any rate table", () => {
    const code = fc.constantFrom(...IRAQ_GOVERNORATES.map((g) => g.code));
    const rate = fc.record(
      {
        fee_iqd: fc.integer({ min: 0, max: 30_000 }),
        free_threshold_iqd: fc.option(fc.integer({ min: 1, max: 500_000 }), { nil: undefined }),
        eta_hours: fc.option(fc.integer({ min: 1, max: 240 }), { nil: undefined }),
      },
      { requiredKeys: ["fee_iqd"] },
    );
    const shipping = fc.record(
      { default_rate: rate, rates: fc.dictionary(code, rate, { maxKeys: 6 }) },
      { requiredKeys: [] },
    );
    fc.assert(
      fc.property(shipping, (cfg) => {
        const shippingCfg = cfg as GovernorateShippingConfig;
        for (const locale of ["ar", "en"] as const) {
          const body = buildPolicyPage("shipping", facts({ commerce: { shipping: shippingCfg } }), locale).body_md;
          for (const g of IRAQ_GOVERNORATES) {
            const fee = computeDeliveryFee(1, 1, { shipping: shippingCfg, governorate: g.code as GovernorateCode });
            if (fee > 0) expect(body).toContain(formatIqdNumber(fee));
          }
          expect(body).not.toMatch(/[{}]|undefined|null|NaN/);
        }
      }),
      { numRuns: 150 },
    );
  });

  it("gives a delivery time only when the shop entered one", () => {
    const none = buildPolicyPage("shipping", facts(), "ar").body_md;
    expect(none).not.toContain("شكد ياخذ التوصيل");
    const promised = buildPolicyPage(
      "shipping",
      facts({ commerce: { delivery_promise: { baghdad_hours: 24, provinces_hours: 72 } } }),
      "ar",
    ).body_md;
    expect(promised).toContain("- بغداد: خلال يوم واحد");
    expect(promised).toContain("- باقي المحافظات: خلال 3 أيام");
    const perRate = buildPolicyPage(
      "shipping",
      facts({ commerce: { shipping: { default_rate: { fee_iqd: 5_000, eta_hours: 48 } } } }),
      "en",
    ).body_md;
    expect(perRate).toContain("Your order arrives within 2 days.");
  });
});

describe("buildPolicyPage — no promise the shop did not make", () => {
  it("keeps the old seeded promises out of every page", () => {
    for (const text of allText(facts())) {
      expect(text).not.toMatch(/14|نفس اليوم|يوم عمل|same-day|business day|سياستنا/i);
    }
  });

  it("states a return window and the door check only when the shop set them", () => {
    const plain = buildPolicyPage("returns", facts(), "ar").body_md;
    expect(plain).not.toContain("مدة الإرجاع");
    expect(plain).not.toContain("تشيّك");
    const set = buildPolicyPage(
      "returns",
      facts({ commerce: { returns_policy: { window_days: 7, inspect_before_paying: true } } }),
      "ar",
    ).body_md;
    expect(set).toContain("تكدر ترجّع طلبك خلال 7 أيام من يوم ما يوصلك.");
    expect(set).toContain("تكدر تفتح الطلب وتشيّك عليه قبل ما تدفع للمندوب.");
    const shipping = buildPolicyPage("shipping", facts({ commerce: { returns_policy: { inspect_before_paying: true } } }), "ar").body_md;
    expect(shipping).toContain("تكدر تفتح الطلب وتشيّك عليه قبل ما تدفع.");
  });

  it("leaves no placeholder in any page, whatever is missing", () => {
    const variants: PolicyFacts[] = [
      facts({ shopName: "" }),
      facts({ shopName: "  [**Shop**](x)  " }),
      facts({ whatsapp: "07802301677", phone: "07802301677" }),
      facts({ whatsapp: "07802301677", phone: "07711112222", commerce: { socials: { email: "hi@shop.iq" } } }),
      facts({ phone: "+964 771 111 2222" }),
      facts({ commerce: { socials: { email: "not an email" } } }),
    ];
    for (const f of variants) {
      for (const text of allText(f)) {
        expect(text).not.toMatch(/[{}]|undefined|null|NaN/);
        expect(text.trim()).not.toBe("");
      }
    }
  });
});

describe("buildPolicyPage — how to reach the shop", () => {
  it("links one number for WhatsApp and calls, in display form", () => {
    const body = buildPolicyPage("shipping", facts({ whatsapp: "07802301677", phone: "07802301677" }), "ar").body_md;
    expect(body).toContain("راسلنا [واتساب](https://wa.me/9647802301677) أو اتصل بينا على [⁦0780 230 1677⁩](tel:07802301677).");
  });

  it("names both numbers when they differ, and the email only when it is one", () => {
    const body = buildPolicyPage(
      "returns",
      facts({ whatsapp: "07802301677", phone: "07711112222", commerce: { socials: { email: "hi@shop.iq" } } }),
      "en",
    ).body_md;
    expect(body).toContain("Message us on [WhatsApp](https://wa.me/9647802301677) at 0780 230 1677, or call us on [0771 111 2222](tel:07711112222).");
    expect(body).toContain("[hi@shop.iq](mailto:hi@shop.iq)");
    const noEmail = buildPolicyPage("returns", facts({ commerce: { socials: { email: "not an email" } } }), "en").body_md;
    expect(noEmail).not.toContain("mailto:");
  });

  it("points at the contact page when the shop shows no number", () => {
    expect(buildPolicyPage("terms", facts(), "ar").body_md).toContain("تكدر تتواصل ويانا من صفحة [تواصل ويانا](/contact).");
  });
});

describe("buildPolicyPage — the shop speaks in its own name", () => {
  it("uses the shop name, cleaned of markdown, and «متجرنا» without one", () => {
    expect(buildPolicyPage("terms", facts(), "ar").body_md).toContain("بيت الحقائب متجر أونلاين بالعراق.");
    expect(buildPolicyPage("terms", facts({ shopName: "  [**Shop**](x)  " }), "en").body_md).toContain("Shopx is an online store in Iraq.");
    expect(buildPolicyPage("privacy", facts({ shopName: "" }), "ar").body_md).toContain("لما تطلب من متجرنا");
  });

  it("writes each page under its own heading", () => {
    expect(KINDS.map((k) => buildPolicyPage(k, facts(), "ar").heading)).toEqual([
      "الشحن والتوصيل",
      "سياسة الإرجاع",
      "سياسة الخصوصية",
      "الشروط والأحكام",
    ]);
    const bodies = new Set(KINDS.map((k) => buildPolicyPage(k, facts(), "ar").body_md));
    expect(bodies.size).toBe(4);
  });

  it("copies Arabic and English for the editor, never Arabic into Kurdish", () => {
    const copy = buildPolicyI18n("shipping", facts(), ["ar", "en", "ku"]);
    expect(Object.keys(copy.body_md_i18n).sort()).toEqual(["ar", "en"]);
    expect(copy.heading_i18n).toEqual({ ar: "الشحن والتوصيل", en: "Shipping & delivery" });
  });
});
