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
  usesPlatformDeliveryFee,
  withBuiltPolicy,
  type PolicyFacts,
  type PolicyKind,
} from "./policy-pages";
import type { GovernorateShippingConfig, LocaleCode, PageConfig, PageId } from "./types/store-config-v2";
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

describe("withBuiltPolicy — a policy page is never blank", () => {
  const POLICY_PAGES: PageId[] = ["policy_shipping", "policy_returns", "policy_privacy", "policy_terms"];

  it("gives a policy page with no sections the policy built from settings, keeping its SEO settings", () => {
    for (const page_id of POLICY_PAGES) {
      const page = withBuiltPolicy({ page_id, sections: [], meta: { noindex: true } });
      expect(page.sections).toEqual([
        { id: `${page_id}-built`, type: "policy_content", enabled: true, base: { heading_i18n: {}, body_md_i18n: {} } },
      ]);
      // Nothing of the merchant's and nothing accepted: it builds, unread.
      expect(policyReviewState(page.sections[0].base)).toBe("pending");
      expect(page.meta).toEqual({ noindex: true });
    }
    const malformed = { page_id: "policy_terms", sections: {} } as unknown as PageConfig;
    expect(withBuiltPolicy(malformed).sections.map((s) => s.id)).toEqual(["policy_terms-built"]);
  });

  it("returns a page that has sections, hidden ones included, and any other page as they are", () => {
    const own: PageConfig = {
      page_id: "policy_returns",
      sections: [{ id: "mine", type: "policy_content", enabled: true, base: {} }],
    };
    const hidden: PageConfig = {
      page_id: "policy_privacy",
      sections: [{ id: "off", type: "policy_content", enabled: false, base: {} }],
    };
    const about: PageConfig = { page_id: "about", sections: [] };
    for (const page of [own, hidden, about]) expect(withBuiltPolicy(page)).toBe(page);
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
    expect(body_md).toContain("أجرة التوصيل 5,000 د.ع لكل المحافظات");
    expect(body_md).not.toContain("75,000");
    expect(computeDeliveryFee(75_000, 1)).toBe(5_000);
  });

  it("knows when it states the platform's fee for a governorate the shop set none for", () => {
    expect(usesPlatformDeliveryFee(facts())).toBe(true);
    const baghdadOnly: GovernorateShippingConfig = { rates: { BG: { fee_iqd: 3_000 } } };
    expect(usesPlatformDeliveryFee(facts({ commerce: { shipping: baghdadOnly } }))).toBe(true);
    const everywhere: GovernorateShippingConfig = { default_rate: { fee_iqd: 4_000 } };
    expect(usesPlatformDeliveryFee(facts({ commerce: { shipping: everywhere } }))).toBe(false);
    expect(buildPolicyPage("shipping", facts({ commerce: { shipping: everywhere } }), "ar").body_md).not.toContain("5,000");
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

  it("never promises a delivery sooner than the shop set, one line per time as printed", () => {
    const shipping: GovernorateShippingConfig = {
      default_rate: { fee_iqd: 6_000, free_threshold_iqd: 100_000, eta_hours: 30 },
      rates: { BG: { fee_iqd: 3_000, eta_hours: 24 }, BA: { fee_iqd: 0 } },
    };
    const ar = buildPolicyPage("shipping", facts({ commerce: { shipping } }), "ar").body_md;
    // 30 hours is two days, never «يوم واحد»; Basra's own rate names no time.
    expect(ar).toContain("- بغداد: خلال يوم واحد");
    expect(ar.match(/خلال يوم واحد/g)).toHaveLength(1);
    expect(ar).toMatch(/- أربيل، [^\n]*: خلال يومين/);
    expect(ar).not.toMatch(/البصرة[^\n]*: خلال/);
    const en = buildPolicyPage("shipping", facts({ commerce: { shipping } }), "en").body_md;
    expect(en).toContain("- Baghdad: within 1 day");
    expect(en).toMatch(/: within 2 days/);

    // Settings that print the same share one line: 30 and 40 hours are both two days.
    const same = buildPolicyPage(
      "shipping",
      facts({ commerce: { shipping: { default_rate: { fee_iqd: 5_000, eta_hours: 40 }, rates: { BG: { fee_iqd: 5_000, eta_hours: 30 } } } } }),
      "ar",
    ).body_md;
    expect(same).toContain("يوصلك الطلب خلال يومين.");
    expect(same).not.toContain("- بغداد");

    // Under a day stays in hours, rounded up; the store-wide promise rounds the same way.
    const hours = buildPolicyPage(
      "shipping",
      facts({ commerce: { delivery_promise: { baghdad_hours: 5.5, provinces_hours: 49 } } }),
      "ar",
    ).body_md;
    expect(hours).toContain("- بغداد: خلال 6 ساعات");
    expect(hours).toContain("- باقي المحافظات: خلال 3 أيام");
  });

  it("tells each governorate a delivery time no sooner than its own setting, for any rate table", () => {
    const code = fc.constantFrom(...IRAQ_GOVERNORATES.map((g) => g.code));
    const rate = fc.record(
      { fee_iqd: fc.integer({ min: 0, max: 30_000 }), eta_hours: fc.option(fc.integer({ min: 1, max: 240 }), { nil: undefined }) },
      { requiredKeys: ["fee_iqd"] },
    );
    const shipping = fc.record({ default_rate: rate, rates: fc.dictionary(code, rate, { maxKeys: 6 }) }, { requiredKeys: [] });
    const hoursOf = (text: string): number => {
      const m = /within (\d+)(h| days?)/.exec(text);
      if (!m) throw new Error(`no time in «${text}»`);
      return Number(m[1]) * (m[2] === "h" ? 1 : 24);
    };
    fc.assert(
      fc.property(shipping, (cfg) => {
        const shippingCfg = cfg as GovernorateShippingConfig;
        const body = buildPolicyPage("shipping", facts({ commerce: { shipping: shippingCfg } }), "en").body_md;
        const set = new Map<string, number>();
        for (const g of IRAQ_GOVERNORATES) {
          const eta = (shippingCfg.rates?.[g.code as GovernorateCode] ?? shippingCfg.default_rate)?.eta_hours;
          if (typeof eta === "number") set.set(g.name_en, eta);
        }
        // The time each governorate is told: one line for all, or its own line,
        // or "Other governorates".
        const told = new Map<string, number>();
        const all = /Your order arrives within [^.]+\./.exec(body);
        if (all) for (const name of set.keys()) told.set(name, hoursOf(all[0]));
        const lines = body.split("\n").filter((l) => /^- .+: within /.test(l));
        let rest: number | null = null;
        for (const line of lines) {
          const names = line.slice(2, line.lastIndexOf(": within")).split(", ");
          if (names[0] === "Other governorates") rest = hoursOf(line);
          else for (const name of names) told.set(name, hoursOf(line));
        }
        if (rest !== null) for (const name of set.keys()) if (!told.has(name)) told.set(name, rest);
        expect([...told.keys()].sort()).toEqual([...set.keys()].sort());
        for (const [name, eta] of set) {
          const said = told.get(name) ?? 0;
          expect(said).toBeGreaterThanOrEqual(eta);
          expect(said - eta).toBeLessThan(eta < 24 ? 1 : 24);
        }
        // Every line names a different time.
        const times = lines.map(hoursOf);
        expect(new Set(times).size).toBe(times.length);
      }),
      { numRuns: 200 },
    );
  });
});

describe("buildPolicyPage — no promise the shop did not make", () => {
  it("keeps the old seeded promises out of every page", () => {
    for (const text of allText(facts())) {
      expect(text).not.toMatch(/14|نفس اليوم|يوم عمل|same-day|business day|سياستنا/i);
    }
  });

  it("promises a confirmation on the shopper's number, never a call the shop may not make", () => {
    // Shops with WhatsApp auto-send confirm by WhatsApp; the shopper calling
    // the shop («اتصل بينا», "call us") is not this promise.
    for (const text of allText(facts({ whatsapp: "07802301677", phone: "07711112222" }))) {
      expect(text).not.toMatch(/نتصل بيك|we call you|we'll call/i);
    }
    expect(buildPolicyPage("shipping", facts(), "ar").body_md).toContain("راح نتواصل وياك على رقمك حتى نأكد الطلب والعنوان");
    expect(buildPolicyPage("terms", facts(), "ar").body_md).toContain("بعد ما تطلب، نتواصل وياك على رقمك حتى نأكد الطلب والعنوان قبل ما يطلع.");
    expect(buildPolicyPage("terms", facts(), "en").body_md).toContain("After you order, we contact you on your number to confirm your order and address before it leaves.");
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

describe("buildPolicyPage — the privacy page says what every store does with a shopper's details", () => {
  const ar = buildPolicyPage("privacy", facts(), "ar").body_md;
  const en = buildPolicyPage("privacy", facts(), "en").body_md;

  it("says the checkout keeps a half-filled order's details before any order (api/cart/abandoned)", () => {
    expect(ar).toContain("## إذا ما كمّلت طلبك");
    expect(ar).toContain("لما تكتب رقمك بصفحة الطلب، نحفظه ويا الاسم والعنوان اللي كتبتهم والمنتجات اللي بسلتك");
    expect(en).toContain("## If you don't finish your order");
    expect(en).toContain("When you type your number on the order page, we keep it with the name and address you typed and what is in your cart");
  });

  it("names WhatsApp and the messaging service among who sees them", () => {
    expect(ar).toContain("تمر من خلال واتساب وخدمة الرسايل اللي نستعملها");
    expect(en).toContain("pass through WhatsApp and the messaging service we use");
  });

  it("says ad tools get the order with hashed contact details and the browser's details, not only a measurement", () => {
    expect(ar).toContain("ندزّلها تفاصيل طلبك ويا معلومات تواصلك ومحافظتك مشفّرة، ومعلومات جهازك ومتصفحك");
    expect(en).toContain("we send them your order details, your contact details and governorate in hashed (scrambled) form, and your device and browser details");
    expect(en).not.toContain("measurement tools");
  });
});

describe("buildPolicyPage — how to reach the shop", () => {
  /** A number as the page shows it: one word that never breaks a line. */
  const shown = (number: string) => number.replaceAll(" ", "\u00a0");

  it("links one number for WhatsApp and calls, in display form", () => {
    const body = buildPolicyPage("shipping", facts({ whatsapp: "07802301677", phone: "07802301677" }), "ar").body_md;
    expect(body).toContain(`راسلنا [واتساب](https://wa.me/9647802301677) أو اتصل بينا على [⁦${shown("0780 230 1677")}⁩](tel:07802301677).`);
  });

  it("names both numbers when they differ, and the email only when it is one", () => {
    const body = buildPolicyPage(
      "returns",
      facts({ whatsapp: "07802301677", phone: "07711112222", commerce: { socials: { email: "hi@shop.iq" } } }),
      "en",
    ).body_md;
    expect(body).toContain(
      `Message us on [WhatsApp](https://wa.me/9647802301677) at ${shown("0780 230 1677")}, or call us on [${shown("0771 111 2222")}](tel:07711112222).`,
    );
    expect(body).toContain("[hi@shop.iq](mailto:hi@shop.iq)");
    const noEmail = buildPolicyPage("returns", facts({ commerce: { socials: { email: "not an email" } } }), "en").body_md;
    expect(noEmail).not.toContain("mailto:");
  });

  it("links a landline the way the footer dials it, with the country code", () => {
    const body = buildPolicyPage("shipping", facts({ phone: "01 555 1234", whatsapp: "0770 123 4567" }), "ar").body_md;
    expect(body).toContain(`اتصل بينا على [⁦${shown("01 555 1234")}⁩](tel:+96415551234)`);
    expect(body).toContain("(https://wa.me/9647701234567)");
    expect(body).not.toContain("tel:+0");
  });

  it("never sends a shopper to /contact, which offers no way to reach a shop without a number", () => {
    // The store's own contact page shows its WhatsApp only with a number,
    // and the pre-builder one is English, with reply times nobody set. The
    // email is the way to reach the shop, when it has one; with nothing,
    // the policy says nothing of reaching it.
    const withEmail = facts({ commerce: { socials: { email: "hi@shop.iq" } } });
    expect(buildPolicyPage("terms", withEmail, "ar").body_md).toContain("راسلنا على الإيميل: [hi@shop.iq](mailto:hi@shop.iq).");
    expect(buildPolicyPage("terms", withEmail, "en").body_md).toContain("Email us at [hi@shop.iq](mailto:hi@shop.iq).");
    expect(buildPolicyPage("terms", facts(), "ar").body_md).not.toContain("## تواصل ويانا");
    expect(buildPolicyPage("shipping", facts(), "ar").body_md).not.toContain("## عندك سؤال؟");
    for (const kind of KINDS) {
      for (const locale of LOCALES) {
        for (const f of [facts(), withEmail]) {
          const body = buildPolicyPage(kind, f, locale).body_md;
          expect(body, `${kind} ${locale}`).not.toContain("/contact");
          // With nothing to say under it, a heading is left out.
          expect(body, `${kind} ${locale}`).not.toMatch(/^## .*\n*(?:## |$(?![\s\S]))/m);
        }
      }
    }
  });

  // An ask to message, call or email the shop, in whole words: «راسلناك»
  // is the shop messaging the shopper, not an ask.
  const ASK = /(?<![ء-ي])(?:راسلنا|احجي ويانا|تواصل ويانا|اتصل بينا)(?![ء-ي])|message us|tell us|contact us|call us|email us|write to/i;

  it("asks no shopper to message, call or email a store that has no number and no email, in any language", () => {
    // What the shopper can still do is said: change or cancel the order
    // when the shop contacts them to confirm it, as every policy promises.
    // A problem after delivery or a privacy request, which they would have
    // no way to raise, is left out. A number too short to dial, a
    // placeholder no button shows and an email that is none reach nobody
    // either.
    const unreachable = [
      facts(),
      facts({ whatsapp: "123", phone: "", commerce: { socials: { email: "not an email" } } }),
      facts({ whatsapp: "07700000000", phone: "9647700000000" }),
    ];
    for (const f of unreachable) {
      for (const kind of KINDS) {
        for (const locale of LOCALES) {
          expect(buildPolicyPage(kind, f, locale).body_md, `${kind} ${locale}`).not.toMatch(ASK);
        }
      }
    }
    for (const kind of ["returns", "terms"] as const) {
      expect(buildPolicyPage(kind, facts(), "ar").body_md, kind).toContain(
        "## تغيير أو إلغاء الطلب\n\nتكدر تغيّر طلبك أو تلغيه لما نتواصل وياك حتى نأكد الطلب، قبل ما يطلع ويا المندوب.",
      );
      expect(buildPolicyPage(kind, facts(), "en").body_md, kind).toContain(
        "## Changing or cancelling an order\n\nYou can change or cancel your order when we contact you to confirm it, before it leaves with the courier.",
      );
    }
    expect(buildPolicyPage("returns", facts(), "ar").body_md).not.toContain("إذا عندك مشكلة بطلبك");
    expect(buildPolicyPage("returns", facts(), "en").body_md).not.toContain("Something wrong with your order?");
    expect(buildPolicyPage("privacy", facts(), "ar").body_md).not.toContain("تريد تعرف أو تمسح معلوماتك؟");
    expect(buildPolicyPage("privacy", facts(), "en").body_md).not.toContain("Want to see or delete your details?");
    // The window and the door check the shop set still show.
    const set = buildPolicyPage("returns", facts({ commerce: { returns_policy: { window_days: 7, inspect_before_paying: true } } }), "ar").body_md;
    expect(set).toContain("تكدر ترجّع طلبك خلال 7 أيام من يوم ما يوصلك.");
    expect(set).toContain("تكدر تفتح الطلب وتشيّك عليه قبل ما تدفع للمندوب.");
    expect(set).not.toMatch(ASK);
  });

  it("keeps every ask where the shop can be reached, by a number or by email", () => {
    for (const f of [facts({ whatsapp: "07802301677" }), facts({ phone: "01 555 1234" }), facts({ commerce: { socials: { email: "hi@shop.iq" } } })]) {
      const returns = buildPolicyPage("returns", f, "ar").body_md;
      expect(returns).toContain("## إذا عندك مشكلة بطلبك\n\nإذا وصلك طلب بيه مشكلة أو مو مثل ما طلبت، راسلنا ويا رقم الطلب");
      expect(returns).not.toContain("تغيير أو إلغاء الطلب");
      expect(buildPolicyPage("privacy", f, "ar").body_md).toContain("## تريد تعرف أو تمسح معلوماتك؟\n\nبس احجي ويانا. ");
      expect(buildPolicyPage("terms", f, "ar").body_md).toContain(
        "## تغيير أو إلغاء الطلب\n\nتريد تغيّر شي بطلبك أو تلغيه؟ راسلنا بأسرع وقت، قبل ما يطلع ويا المندوب.",
      );
      expect(buildPolicyPage("terms", f, "en").body_md).toContain(
        "## Changing or cancelling an order\n\nWant to change or cancel your order? Message us as soon as you can, before it leaves with the courier.",
      );
    }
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
