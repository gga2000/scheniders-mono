import { beforeEach, describe, expect, it, vi } from "vitest";

const headerStore = new Map<string, string>();
vi.mock("next/headers", () => ({
  headers: async () => ({ get: (k: string) => headerStore.get(k) ?? null }),
}));
import type { PageConfig, StoreCommerceConfig, StoreConfigV2 } from "@scheniders/shared";
import type { SectionTenant } from "@scheniders/sections";
import {
  articleJsonLd,
  faqItemsFromPage,
  faqJsonLd,
  itemListJsonLd,
  productJsonLd,
  returnPolicyJsonLd,
  shippingDetailsJsonLd,
  metaDescription,
  organizationJsonLd,
  storeDisplayName,
  storeOgImage,
  storeSocialProfiles,
} from "./seo";

describe("itemListJsonLd", () => {
  const items = [
    { name: "عطر فيوجن", url: "https://x.test/products/fusion" },
    { name: "عطر ويفر", url: "https://x.test/products/wayfarer" },
  ];

  it("lists the products in render order, pointing at their own pages", () => {
    const ld = itemListJsonLd({ name: "الأكثر مبيعاً", items }) as Record<
      string,
      unknown
    >;
    expect(ld["@type"]).toBe("ItemList");
    expect(ld.numberOfItems).toBe(2);
    const els = ld.itemListElement as { position: number; url: string }[];
    expect(els.map((e) => e.position)).toEqual([1, 2]);
    expect(els[0].url).toBe("https://x.test/products/fusion");
  });

  it("does not restate the products themselves", () => {
    // The full Product markup lives on each product's own page. A second
    // copy on a listing page is what gets flagged as mismatched.
    const ld = JSON.stringify(itemListJsonLd({ name: "x", items }));
    expect(ld).not.toContain('"@type":"Product"');
    expect(ld).not.toContain("priceCurrency");
    expect(ld).not.toContain("availability");
  });

  it("returns null rather than describing nothing", () => {
    expect(itemListJsonLd({ name: "x", items: [] })).toBeNull();
  });
});

describe("faqJsonLd", () => {
  it("emits only pairs that have both a question and an answer", () => {
    const ld = faqJsonLd([
      { question: "الدفع عند الاستلام؟", answer: "نعم." },
      { question: "سؤال بلا جواب", answer: "   " },
      { question: "  ", answer: "جواب بلا سؤال" },
    ]) as Record<string, unknown>;
    const entities = ld.mainEntity as { name: string }[];
    expect(entities).toHaveLength(1);
    expect(entities[0].name).toBe("الدفع عند الاستلام؟");
  });

  it("returns null when nothing is answerable", () => {
    expect(faqJsonLd([])).toBeNull();
    expect(faqJsonLd([{ question: "س", answer: "" }])).toBeNull();
  });
});

describe("productJsonLd — rating honesty", () => {
  const base = {
    name: "عطر",
    url: "https://x.test/p",
    price: 36750,
    inStock: true,
    brand: "شنايدر",
    seller: "شنايدر",
  };

  it("omits aggregateRating entirely when there are no reviews", () => {
    // An aggregateRating of 0 from 0 reviews is a fabricated rating.
    const ld = JSON.stringify(
      productJsonLd({ ...base, ratingCount: 0, ratingAverage: 0 }),
    );
    expect(ld).not.toContain("aggregateRating");
  });

  it("prices in IQD and reflects real stock", () => {
    const out = productJsonLd({ ...base, inStock: false }) as {
      offers: Record<string, unknown>;
    };
    expect(out.offers.priceCurrency).toBe("IQD");
    expect(out.offers.availability).toBe("https://schema.org/OutOfStock");
  });
});

// W7.5 — structured data. The rule these tests exist to hold: a rich result
// may only ever repeat something the store actually says. A missing
// recommended field is a Search Console warning; a wrong one is a lie in a
// search result, so every builder omits rather than invents.

/** Narrows a builder's result for the assertions that follow. */
function defined<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) {
    throw new Error("expected the builder to emit a value");
  }
  return value;
}

describe("productJsonLd — seller, sku and honest omissions", () => {
  const base = {
    name: "عطر",
    url: "https://x.iq/products/p",
    price: 25000,
    inStock: true,
    brand: "باريس كورنر",
    seller: "متجر",
  };

  it("names the seller and the sku, and prices in IQD with no tax", () => {
    const ld = productJsonLd({ ...base, sku: "SKU-1" });
    const offer = ld.offers as Record<string, unknown>;
    expect(ld.sku).toBe("SKU-1");
    expect(offer.priceCurrency).toBe("IQD");
    expect(offer.seller).toEqual({ "@type": "Organization", name: "متجر" });
    expect(offer.availability).toBe("https://schema.org/InStock");
  });

  it("names the brand and the store apart: the brand does not sell here", () => {
    expect(productJsonLd(base).brand).toEqual({ "@type": "Brand", name: "باريس كورنر" });
  });

  it("states the old price only when it is above the price", () => {
    const spec = (listPrice: number | null) =>
      (productJsonLd({ ...base, listPrice }).offers as Record<string, unknown>).priceSpecification;
    expect(spec(42000)).toEqual({
      "@type": "UnitPriceSpecification",
      priceType: "https://schema.org/StrikethroughPrice",
      price: 42000,
      priceCurrency: "IQD",
    });
    expect(spec(25000)).toBeUndefined();
    expect(spec(null)).toBeUndefined();
  });

  it("omits the sku when the merchant set none", () => {
    expect(productJsonLd({ ...base, sku: null }).sku).toBeUndefined();
    expect(productJsonLd({ ...base, sku: "" }).sku).toBeUndefined();
  });

  it("rounds a real rating and emits none without reviews", () => {
    expect(productJsonLd(base).aggregateRating).toBeUndefined();
    expect(
      productJsonLd({ ...base, ratingCount: 0, ratingAverage: 5 })
        .aggregateRating,
    ).toBeUndefined();
    const rated = productJsonLd({
      ...base,
      ratingCount: 3,
      ratingAverage: 4.666,
    });
    expect(rated.aggregateRating).toEqual({
      "@type": "AggregateRating",
      ratingValue: 4.67,
      reviewCount: 3,
    });
  });

  it("never claims a condition or a price expiry it cannot know", () => {
    const offer = productJsonLd(base).offers as Record<string, unknown>;
    expect(offer.itemCondition).toBeUndefined();
    expect(offer.priceValidUntil).toBeUndefined();
  });

  it("omits shipping and returns when the merchant configured neither", () => {
    const offer = productJsonLd(base).offers as Record<string, unknown>;
    expect(offer.shippingDetails).toBeUndefined();
    expect(offer.hasMerchantReturnPolicy).toBeUndefined();
  });

  it("carries the shipping and returns it is given into the offer", () => {
    const shippingDetails = defined(
      shippingDetailsJsonLd({ minFeeIqd: 5000, maxFeeIqd: 5000 }),
    );
    const returnPolicy = defined(returnPolicyJsonLd({ returns_policy: { window_days: 7 } }));
    const offer = productJsonLd({ ...base, shippingDetails, returnPolicy })
      .offers as Record<string, unknown>;
    expect(offer.shippingDetails).toBe(shippingDetails);
    expect(offer.hasMerchantReturnPolicy).toBe(returnPolicy);
  });
});

describe("shippingDetailsJsonLd", () => {
  it("states one rate when the fee is the same everywhere", () => {
    const d = defined(
      shippingDetailsJsonLd({ minFeeIqd: 5000, maxFeeIqd: 5000 }),
    );
    expect(d.shippingRate).toEqual({
      "@type": "MonetaryAmount",
      currency: "IQD",
      value: 5000,
    });
    expect(d.shippingDestination).toEqual({
      "@type": "DefinedRegion",
      addressCountry: "IQ",
    });
    expect(d.deliveryTime).toBeUndefined();
  });

  it("states free delivery as a zero rate, not as no rate", () => {
    const d = defined(shippingDetailsJsonLd({ minFeeIqd: 0, maxFeeIqd: 0 }));
    expect(d.shippingRate).toEqual({
      "@type": "MonetaryAmount",
      currency: "IQD",
      value: 0,
    });
  });

  it("states the range when governorates differ — the same range the product page shows", () => {
    const d = defined(
      shippingDetailsJsonLd({ minFeeIqd: 5000, maxFeeIqd: 8000 }),
    );
    expect(d.shippingRate).toEqual({
      "@type": "MonetaryAmount",
      currency: "IQD",
      minValue: 5000,
      maxValue: 8000,
    });
  });

  it("gives a delivery time only when the merchant published an ETA, rounded up to whole days", () => {
    expect(
      defined(
        shippingDetailsJsonLd({
          minFeeIqd: 5000,
          maxFeeIqd: 5000,
          etaHours: null,
        }),
      ).deliveryTime,
    ).toBeUndefined();
    const d = defined(
      shippingDetailsJsonLd({
        minFeeIqd: 5000,
        maxFeeIqd: 5000,
        etaHours: { min: 18, max: 48 },
      }),
    );
    expect(
      (d.deliveryTime as Record<string, Record<string, unknown>>).transitTime,
    ).toMatchObject({ minValue: 1, maxValue: 2, unitCode: "DAY" });
  });

  it("says nothing at all for a nonsense fee", () => {
    expect(
      shippingDetailsJsonLd({ minFeeIqd: -1, maxFeeIqd: 5000 }),
    ).toBeUndefined();
    expect(
      shippingDetailsJsonLd({ minFeeIqd: Number.NaN, maxFeeIqd: 0 }),
    ).toBeUndefined();
  });

  it("states the min alone rather than a null max", () => {
    // An unusable max used to serialise as `"maxValue": null`, which is a
    // malformed Offer — Google reads a broken shipping rate, not a missing
    // one, and a wrong field is worse than an absent one.
    for (const maxFeeIqd of [Number.NaN, Number.POSITIVE_INFINITY]) {
      const d = defined(shippingDetailsJsonLd({ minFeeIqd: 5000, maxFeeIqd }));
      expect(d.shippingRate).toEqual({
        "@type": "MonetaryAmount",
        currency: "IQD",
        value: 5000,
      });
      expect(JSON.stringify(d)).not.toContain("null");
    }
  });

  it("ignores a max below the min", () => {
    const d = defined(
      shippingDetailsJsonLd({ minFeeIqd: 5000, maxFeeIqd: 1000 }),
    );
    expect(d.shippingRate).toEqual({
      "@type": "MonetaryAmount",
      currency: "IQD",
      value: 5000,
    });
  });
});

describe("returnPolicyJsonLd", () => {
  const returns = (window_days: number) => ({ returns_policy: { window_days } });

  it("states the merchant's own window, and nothing when they set none", () => {
    expect(returnPolicyJsonLd(returns(7))).toEqual({
      "@type": "MerchantReturnPolicy",
      applicableCountry: "IQ",
      returnPolicyCategory:
        "https://schema.org/MerchantReturnFiniteReturnWindow",
      merchantReturnDays: 7,
    });
    for (const settings of [undefined, null, {}, returns(0), returns(-3), returns(Number.NaN)]) {
      expect(returnPolicyJsonLd(settings)).toBeUndefined();
    }
  });

  it("names a window only in whole days, as the policy pages, checkout and product page do", () => {
    // A window the shop's own pages do not name (returnWindowDays) is not
    // one to tell Google either: 2.5 days was sent as 3, and 0.4 as 0
    // days with a finite window.
    for (const days of [2.5, 0.4]) {
      expect(returnPolicyJsonLd(returns(days))).toBeUndefined();
    }
  });

  it("states no window the store's returns policy does not name: 7.5 days is none, never 8", () => {
    // The returns policy, the FAQ and the checkout name a window only in
    // whole days (returnWindowDays); the rich result says the same.
    expect(returnPolicyJsonLd({ returns_policy: { window_days: 7.5 } })).toBeUndefined();
  });

  it("claims nothing about who pays for the return", () => {
    const p = defined(returnPolicyJsonLd(returns(14)));
    expect(p.returnFees).toBeUndefined();
    expect(p.returnMethod).toBeUndefined();
  });
});

describe("faqItemsFromPage", () => {
  const page = (sections: unknown[]) =>
    ({ page_id: "faq", sections }) as unknown as PageConfig;
  const q = (ar: string, a: string) => ({ q_i18n: { ar }, a_i18n: { ar: a } });
  /** The store a page renders for: its commerce settings and the WhatsApp
   *  number its buttons open, if it has one. */
  const shop = (commerce: StoreCommerceConfig, whatsapp?: string): SectionTenant => ({
    id: "t1",
    business_name: "متجر",
    slug: "shop",
    status: "active",
    branding: {},
    store_config: whatsapp ? { contact: { whatsapp_number: whatsapp } } : null,
    store_config_v2: { commerce, enabled_locales: ["ar"] },
  });

  it("reads the merchant's own questions out of either FAQ section", () => {
    const items = faqItemsFromPage(
      page([
        {
          id: "1",
          type: "faq_accordion",
          enabled: true,
          base: { items: [q("سؤال؟", "جواب.")] },
        },
        {
          id: "2",
          type: "faq_contact_split",
          enabled: true,
          base: { items: [q("ثاني؟", "ثاني.")] },
        },
        { id: "3", type: "product_grid", enabled: true, base: {} },
      ]),
      "ar",
      undefined,
    );
    expect(items).toEqual([
      { question: "سؤال؟", answer: "جواب." },
      { question: "ثاني؟", answer: "ثاني." },
    ]);
  });

  it("skips a disabled section, and a half-filled question", () => {
    expect(
      faqItemsFromPage(
        page([
          {
            id: "1",
            type: "faq_accordion",
            enabled: false,
            base: { items: [q("مخفي؟", "مخفي.")] },
          },
          {
            id: "2",
            type: "faq_accordion",
            enabled: true,
            base: { items: [{ q_i18n: { ar: "بلا جواب؟" } }] },
          },
        ]),
        "ar",
        undefined,
      ),
    ).toEqual([]);
  });

  it("feeds an FAQPage only when the page has questions", () => {
    expect(faqItemsFromPage(null, "ar", undefined)).toEqual([]);
    expect(faqJsonLd(faqItemsFromPage(null, "ar", undefined))).toBeNull();
    const ld = defined(
      faqJsonLd(
        faqItemsFromPage(
          page([
            {
              id: "1",
              type: "faq_accordion",
              enabled: true,
              base: { items: [q("س؟", "ج.")] },
            },
          ]),
          "ar",
          undefined,
        ),
      ),
    );
    expect(ld.mainEntity as unknown[]).toHaveLength(1);
  });

  it("says only what the page says: a promise question answers from the store's settings", () => {
    // A question the templates seed to ask how long delivery takes, left
    // without an answer of the merchant's: the page answers it with the
    // time the shop set, or does not show it — and the rich result follows.
    const delivery = page([
      {
        id: "1",
        type: "faq_accordion",
        enabled: true,
        base: { items: [{ q_i18n: { ar: "شكد يطول التوصيل؟" }, a_i18n: {} }, q("سؤال؟", "جواب.")] },
      },
    ]);
    expect(faqItemsFromPage(delivery, "ar", undefined)).toEqual([{ question: "سؤال؟", answer: "جواب." }]);
    expect(
      faqItemsFromPage(delivery, "ar", shop({ shipping: { default_rate: { fee_iqd: 5000, eta_hours: 48 } } })),
    ).toEqual([
      { question: "شكد يطول التوصيل؟", answer: "يوصلك الطلب خلال يومين." },
      { question: "سؤال؟", answer: "جواب." },
    ]);
  });

  it("answers the returns question as the page does: an ask to message only a shop the shopper can reach", () => {
    const returns = page([
      {
        id: "1",
        type: "faq_contact_split",
        enabled: true,
        base: { items: [{ q_i18n: { ar: "هل أقدر أستبدل أو أرجع الطلب؟" }, a_i18n: {} }] },
      },
    ]);
    expect(faqItemsFromPage(returns, "ar", shop({}))).toEqual([
      {
        question: "هل أقدر أستبدل أو أرجع الطلب؟",
        answer: "تكدر تغيّر طلبك أو تلغيه لما نتواصل وياك حتى نأكد الطلب، قبل ما يطلع ويا المندوب.",
      },
    ]);
    expect(faqItemsFromPage(returns, "ar", shop({}, "07701234567"))).toEqual([
      {
        question: "هل أقدر أستبدل أو أرجع الطلب؟",
        answer: "إذا وصلك طلب بيه مشكلة أو مو مثل ما طلبت، راسلنا ونتفاهم وياك على الحل.",
      },
    ]);
  });

  it("keeps the merchant's own answer under a promise question", () => {
    const own = page([
      {
        id: "1",
        type: "faq_contact_split",
        enabled: true,
        base: { items: [q("شكد يطول التوصيل؟", "نوصل بغداد بيومها.")] },
      },
    ]);
    expect(faqItemsFromPage(own, "ar", undefined)).toEqual([
      { question: "شكد يطول التوصيل؟", answer: "نوصل بغداد بيومها." },
    ]);
  });

  it("describes no seeded time or window a store holds in Arabic-Indic digits, as stores seeded before 16 Nov 2026 do", () => {
    // The answers exactly as the templates seeded them until #1206 moved
    // their numbers to Latin digits.
    const seeded = page([
      {
        id: "1",
        type: "faq_accordion",
        enabled: true,
        base: {
          items: [
            q("كيف ألغي طلبي؟", "تكدر تلغي خلال أول ١٢ ساعة من الطلب عبر واتساب. بعدها الطلب غالباً انشحن."),
            q("متى يوصل طلبي؟", "بغداد عادة خلال يوم، وبقية المحافظات خلال ١–٣ أيام من تثبيت الطلب."),
          ],
        },
      },
    ]);
    expect(faqItemsFromPage(seeded, "ar", undefined)).toEqual([
      { question: "كيف ألغي طلبي؟", answer: "تريد تلغي طلبك؟ راسلنا على واتساب بأسرع وقت." },
    ]);
  });
});

describe("articleJsonLd", () => {
  const base = { headline: "كيف تختار عطرك", url: "https://x.iq/p/guide" };

  it("describes a guide with only the fields the merchant set", () => {
    const ld = defined(
      articleJsonLd({
        ...base,
        description: "دليل قصير",
        imageUrl: "https://cdn.x.iq/cover.jpg",
        datePublished: "2026-09-01",
        author: "سارة",
        publisherName: "متجر",
      }),
    );
    expect(ld["@type"]).toBe("Article");
    expect(ld.mainEntityOfPage).toEqual({
      "@type": "WebPage",
      "@id": base.url,
    });
    expect(ld.image).toEqual(["https://cdn.x.iq/cover.jpg"]);
    expect(ld.datePublished).toBe("2026-09-01");
    expect(ld.author).toEqual({ "@type": "Person", name: "سارة" });
    expect(ld.publisher).toEqual({ "@type": "Organization", name: "متجر" });
  });

  it("invents no author, date, image, description or publisher", () => {
    const ld = defined(
      articleJsonLd({ ...base, author: "  ", description: " " }),
    );
    for (const key of [
      "author",
      "datePublished",
      "dateModified",
      "image",
      "description",
      "publisher",
    ]) {
      expect(ld[key]).toBeUndefined();
    }
  });

  it("emits nothing without a headline", () => {
    expect(articleJsonLd({ ...base, headline: "   " })).toBeUndefined();
  });
});

describe("storeDisplayName", () => {
  it("prefers the builder brand name over the legal business name", () => {
    expect(
      storeDisplayName({
        business_name: "Scheniders Iraq",
        store_config_v2: { brand_kit: { identity: { name: " شنايدر " } } },
      }),
    ).toBe("شنايدر");
  });

  it("falls back to the business name when no brand name is set", () => {
    expect(storeDisplayName({ business_name: "Scheniders Iraq", store_config_v2: null })).toBe("Scheniders Iraq");
    expect(
      storeDisplayName({
        business_name: "Scheniders Iraq",
        store_config_v2: { brand_kit: { identity: { name: "  " } } },
      }),
    ).toBe("Scheniders Iraq");
  });
});

describe("metaDescription", () => {
  it("flattens a multi-paragraph story into one line", () => {
    expect(metaDescription("أول رشة: الليمون.\n\nالقلب: الورد.")).toBe("أول رشة: الليمون. القلب: الورد.");
  });

  it("cuts long text at a word boundary with an ellipsis", () => {
    const long = "عطر ".repeat(60);
    const out = metaDescription(long, 40);
    expect(out?.length).toBeLessThanOrEqual(40);
    expect(out?.endsWith("عطر…")).toBe(true);
  });

  it("returns nothing for empty text", () => {
    expect(metaDescription("  \n ")).toBeUndefined();
    expect(metaDescription(null)).toBeUndefined();
  });
});

describe("storeOgImage", () => {
  const home = (og?: string) => [{ page_id: "home", sections: [], meta: og ? { og_image_url: og } : undefined }];

  it("prefers the brand kit image", () => {
    expect(
      storeOgImage({
        store_config: { seo: { og_image_url: "https://x/legacy.jpg" } },
        store_config_v2: { brand_kit: { identity: { og_image_url: "https://x/brand.jpg" } }, pages: home("https://x/home.jpg") },
      }),
    ).toBe("https://x/brand.jpg");
  });

  it("falls back to legacy SEO, then the home page image", () => {
    expect(
      storeOgImage({ store_config: { seo: { og_image_url: "https://x/legacy.jpg" } }, store_config_v2: { pages: home("https://x/home.jpg") } }),
    ).toBe("https://x/legacy.jpg");
    expect(storeOgImage({ store_config_v2: { brand_kit: { identity: { og_image_url: "" } }, pages: home("https://x/home.jpg") } })).toBe(
      "https://x/home.jpg",
    );
  });

  it("is undefined when nothing is set or pages are malformed", () => {
    expect(storeOgImage({ store_config_v2: { pages: "bad" } })).toBeUndefined();
    expect(storeOgImage({})).toBeUndefined();
  });
});

describe("organizationJsonLd — the store's own identity", () => {
  it("names an online store, with its logo and social pages", () => {
    const ld = organizationJsonLd({
      name: "الواحة",
      url: "https://oasis.test",
      logo: "https://cdn.test/logo.png",
      profiles: ["https://www.instagram.com/oasis"],
    });
    expect(ld["@type"]).toBe("OnlineStore");
    expect(ld.logo).toBe("https://cdn.test/logo.png");
    expect(ld.sameAs).toEqual(["https://www.instagram.com/oasis"]);
  });

  it("leaves out social pages a store has not linked", () => {
    expect(organizationJsonLd({ name: "س", url: "https://x.test", profiles: [] })).not.toHaveProperty("sameAs");
  });

  it("reads the footer's links and skips what is not a full address", () => {
    const config = (social_links: unknown) =>
      ({ globals: { footer: { base: { social_links } } } }) as unknown as StoreConfigV2;
    expect(
      storeSocialProfiles(
        config({ tiktok: " https://www.tiktok.com/@oasis ", instagram: "@oasis", facebook: "", twitter: "javascript:alert(1)" }),
      ),
    ).toEqual(["https://www.tiktok.com/@oasis"]);
    expect(storeSocialProfiles(config(undefined))).toEqual([]);
    expect(storeSocialProfiles(null)).toEqual([]);
  });
});
