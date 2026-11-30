// Optional smoke render — proves a section component returns markup
// when fed defaultProps + a fake runtime. Skipped from the acceptance
// command (which only runs `_registry.test.ts`), but a useful safety
// net during iteration. Run with `npx vitest run sections/_render-smoke`.

import { describe, expect, it } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StoreBaseProvider } from "./helpers/store-context";

import trust_strip from "./trust_strip";
import hero_image from "./hero_image";
import pdp_direct_order from "./pdp_direct_order";
import product_grid from "./product_grid";
import policy_content from "./policy_content";
import search_results_grid from "./search_results_grid";
import { RenderPage } from "./RenderSection";
import { toSectionTenant } from "./helpers/section-tenant";
import { withBuiltPolicy } from "@scheniders/shared/policy-pages";
import type { PageConfig } from "@scheniders/shared";
import type { Product, SectionTenant } from "./types";

const runtime = {
  page_id: "home" as const,
  breakpoint: "mobile" as const,
  locale: "en" as const,
  audience_segments: [],
  ab_test_arms: {},
  now: new Date("2026-05-15T00:00:00Z"),
};

const renderCtx = {
  tenant: {} as never,
  runtime,
  products: [],
  categories: [],
};

describe("section render smoke", () => {
  it("trust_strip renders pills", () => {
    const Render = trust_strip.render;
    const html = renderToStaticMarkup(
      React.createElement(
        StoreBaseProvider,
        { base: "", children: null },
        React.createElement(Render, {
          props: trust_strip.defaultProps,
          ctx: renderCtx,
        } as never),
      ),
    );
    expect(html).toContain("Cash on delivery");
    // Phase 1C: pills read semantic tokens, never the Candy palette.
    expect(html).toContain("var(--bk-success");
    expect(html).not.toMatch(/bg-candy-/);
  });

  it("hero_image renders title + CTA", () => {
    const Render = hero_image.render;
    const html = renderToStaticMarkup(
      React.createElement(
        StoreBaseProvider,
        { base: "", children: null },
        React.createElement(Render, {
          props: hero_image.defaultProps,
          ctx: renderCtx,
        } as never),
      ),
    );
    expect(html).toContain("The new collection has arrived");
    expect(html).toContain("Shop the drop");
  });
});

// ── Honest review stats: sections render REAL ratings, never fabricated ──

const baseProduct: Product = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Test product",
  price: 25000,
  stock_quantity: 10,
  reserved_quantity: 0,
  is_archived: false,
};

const chipProps = {
  ...pdp_direct_order.defaultProps,
  rating_chip_i18n: {
    en: "Over {count} positive reviews",
    ar: "أكثر من {count} تقييم إيجابي",
  },
};

function renderPdp(product: Product): string {
  const Render = pdp_direct_order.render;
  return renderToStaticMarkup(
    React.createElement(
      StoreBaseProvider,
      { base: "", children: null },
      React.createElement(Render, {
        props: chipProps,
        ctx: { ...renderCtx, product },
      } as never),
    ),
  );
}

describe("pdp_direct_order rating chip (honest numbers)", () => {
  it("replaces {count} with the real review count and fills real stars", () => {
    const html = renderPdp({
      ...baseProduct,
      review_count: 134,
      avg_rating: 3.4,
    });
    expect(html).toContain("Over 134 positive reviews");
    // 3.4 rounds to 3 filled stars + 2 faded — never a blanket 5/5. The
    // `Stars` primitive draws SVGs: filled = accent fill, empty = faint ink.
    expect(html).toContain('aria-label="3.4 / 5"');
    expect(html.match(/fill="var\(--bk-accent/g)?.length).toBe(3);
    expect(html.match(/fill="var\(--bk-ink-faint/g)?.length).toBe(2);
  });

  it("hides the chip entirely when the product has no reviews", () => {
    const html = renderPdp(baseProduct);
    expect(html).not.toContain("positive reviews");
    expect(html).not.toContain("★");
    // Sanity: the rest of the section still rendered.
    expect(html).toContain("Test product");
  });
});

describe("product_grid price_pill stars (honest numbers)", () => {
  function renderGrid(product: Product): string {
    const Render = product_grid.render;
    return renderToStaticMarkup(
      React.createElement(
        StoreBaseProvider,
        { base: "", children: null },
        React.createElement(Render, {
          props: {
            ...product_grid.defaultProps,
            card_style: "price_pill",
            show_stars: true,
          },
          ctx: { ...renderCtx, products: [product] },
        } as never),
      ),
    );
  }

  it("renders real avg stars + count when reviews exist", () => {
    const html = renderGrid({
      ...baseProduct,
      review_count: 12,
      avg_rating: 4.2,
    });
    expect(html).toContain("(12)");
    expect(html).toContain('aria-label="4.2 / 5"');
  });

  it("renders no stars for a product without reviews, even with show_stars on", () => {
    const html = renderGrid(baseProduct);
    expect(html).not.toContain("aria-label=");
    expect(html).not.toContain("(0)");
    expect(html).toContain("Test product");
  });
});

// ── Phase 0 (signature audit): PDP layout + honest urgency ──

describe("pdp_direct_order gallery layout (P0-1)", () => {
  it("clamps both grid columns so a long thumbnail strip cannot widen the page", () => {
    const Render = pdp_direct_order.render;
    const html = renderToStaticMarkup(
      React.createElement(
        StoreBaseProvider,
        { base: "", children: null },
        React.createElement(Render, {
          props: { ...pdp_direct_order.defaultProps, show_gallery: true },
          ctx: {
            ...renderCtx,
            product: {
              ...baseProduct,
              image_url: "https://example.com/main.jpg",
              gallery_urls: Array.from(
                { length: 12 },
                (_, i) => `https://example.com/g${i}.jpg`,
              ),
            },
          },
        } as never),
      ),
    );
    expect(html).toContain("grid-cols-[minmax(0,1fr)]");
    expect(html).toContain("lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]");
    // Gallery column, thumbnail strip and order card all opt out of the
    // min-width:auto grid default.
    expect(html.match(/min-w-0/g)?.length ?? 0).toBeGreaterThanOrEqual(3);
    // The form is addressable by the sticky bar's scroll_to_form kind.
    expect(html).toContain('id="direct-order"');
  });
});

describe("pdp_direct_order stock urgency threshold (P1-4)", () => {
  const urgencyProps = {
    ...pdp_direct_order.defaultProps,
    stock_urgency_i18n: { en: "Only {count} left", ar: "باقي {count}" },
  };
  function renderUrgency(stock: number, max?: number): string {
    const Render = pdp_direct_order.render;
    return renderToStaticMarkup(
      React.createElement(
        StoreBaseProvider,
        { base: "", children: null },
        React.createElement(Render, {
          props:
            max === undefined
              ? urgencyProps
              : { ...urgencyProps, urgency_max_stock: max },
          ctx: {
            ...renderCtx,
            product: { ...baseProduct, stock_quantity: stock },
          },
        } as never),
      ),
    );
  }
  it("shows the line at or below the threshold", () => {
    expect(renderUrgency(5)).toContain("Only 5 left");
    expect(renderUrgency(10)).toContain("Only 10 left");
  });
  it("hides the line above the threshold (51 units is not scarcity)", () => {
    // Match the copy, not the bare word: "left" also appears in layout
    // classes (the governorate select's leading-icon `left-3.5`).
    expect(renderUrgency(51)).not.toMatch(/Only \d+ left/);
  });
  it("honours a custom threshold and 0 = never", () => {
    expect(renderUrgency(51, 100)).toContain("Only 51 left");
    expect(renderUrgency(1, 0)).not.toMatch(/Only \d+ left/);
  });
});

// ── Phase 1C (signature audit): commerce sections tokenised ──

describe("policy_content (P1-9, P3-11)", () => {
  const shop = {
    id: "t1",
    business_name: "Bag House",
    store_config: { contact: { whatsapp_number: "07802301677", phone_number: null } },
    store_config_v2: { commerce: {} },
  };
  function renderPolicy(
    extra: Partial<typeof policy_content.defaultProps>,
    page_id = "policy_shipping",
    base = "",
  ): string {
    const Render = policy_content.render;
    return renderToStaticMarkup(
      React.createElement(
        StoreBaseProvider,
        { base, children: null },
        React.createElement(Render, {
          props: { ...policy_content.defaultProps, ...extra },
          ctx: { ...renderCtx, tenant: shop, runtime: { ...runtime, page_id } },
        } as never),
      ),
    );
  }

  it("renders the page's own policy, written from the shop's settings, under the page h1", () => {
    const html = renderPolicy({});
    expect(html).toMatch(/<h1[^>]*>Shipping &amp; delivery<\/h1>/);
    expect(html).toContain("Policies");
    expect(html).toContain("Delivery costs 5,000 IQD to every governorate");
    expect(html).toContain('href="https://wa.me/9647802301677"');
    expect(html).not.toContain("scribble-underline");
    // Click-to-edit would flatten the built markdown into one line, and
    // leaving the built heading would save it as the merchant's own.
    expect(html).not.toContain('data-i18n-field="body_md_i18n"');
    expect(html).not.toContain('data-i18n-field="heading_i18n"');
    expect(renderPolicy({}, "policy_privacy")).toMatch(/<h1[^>]*>Privacy policy<\/h1>/);
  });

  it("shows the policy built from settings in place of the text every store was seeded with", () => {
    const html = renderPolicy({
      heading_i18n: { en: "Our policy", ar: "سياستنا" },
      body_md_i18n: {
        en: "## Overview\n\nWe deliver across Iraq with cash on delivery and a free inspection on arrival.\n\n## What's included\n\n- Free inspection on delivery\n- Same-day Baghdad shipping\n- **14-day returns** on unopened items\n- Cash on delivery across every governorate\n\n## How to contact us\n\nReach out on WhatsApp or via the contact page — we reply within one business day.",
      },
    });
    expect(html).not.toContain("Our policy");
    expect(html).not.toContain("Same-day");
    expect(html).not.toContain("14-day");
    expect(html).toContain("Shipping &amp; delivery");
    // The seeded heading is the platform's: the built one shows, not editable in place.
    expect(html).not.toContain('data-i18n-field="heading_i18n"');
  });

  it("keeps the merchant's own text word for word", () => {
    const html = renderPolicy({
      heading_i18n: { en: "How we ship" },
      body_md_i18n: { en: "We ship on **Saturdays**." },
    });
    expect(html).toMatch(/<h1[^>]*>How we ship<\/h1>/);
    expect(html).toContain("<strong>Saturdays</strong>");
    expect(html).not.toContain("Delivery costs");
    expect(html).toContain('data-i18n-field="body_md_i18n"');
    expect(html).toContain('data-i18n-field="heading_i18n"');
    // A heading of their own over the built body stays editable in place.
    const ownHeading = renderPolicy({ heading_i18n: { en: "How we ship" } });
    expect(ownHeading).toContain('data-i18n-field="heading_i18n"');
    expect(ownHeading).not.toContain('data-i18n-field="body_md_i18n"');
  });

  it("writes nothing of its own on the about and contact pages", () => {
    expect(renderPolicy({}, "about")).toBe("");
    const contact = renderPolicy(
      { heading_i18n: { en: "Our policy", ar: "سياستنا" }, body_md_i18n: { en: "Call us any day." } },
      "contact",
    );
    expect(contact).toContain("Call us any day.");
    // The seeded «Our policy» title above a contact block said nothing true.
    expect(contact).not.toContain("Our policy");
    expect(contact).not.toMatch(/<h[12]/);
  });

  it("hides the last-updated line without a date, and formats it when set", () => {
    expect(renderPolicy({})).not.toContain("Last updated");
    const html = renderPolicy({ last_updated: "2026-09-01" });
    expect(html).toContain("Last updated");
    // React keeps the camelCase attribute name in static markup.
    expect(html).toContain('dateTime="2026-09-01"');
    expect(html).toContain("September 1, 2026");
  });

  it("renders [text](url) links for safe schemes only", () => {
    const html = renderPolicy({
      body_md_i18n: {
        en: "Call [us](tel:+9647700000000) or [visit](https://example.com). Never [this](javascript:alert(1)).",
      },
    });
    expect(html).toContain('href="tel:+9647700000000"');
    expect(html).toContain('href="https://example.com"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).not.toContain("javascript:");
    expect(html).toContain("this");
  });

  it("keeps links to the store's own pages inside the store on a /s/{slug} address", () => {
    expect(renderPolicy({})).toContain('href="/track"');
    const shipping = renderPolicy({}, "policy_shipping", "/s/bag-house");
    expect(shipping).toContain('href="/s/bag-house/track"');
    expect(shipping).toContain('href="https://wa.me/9647802301677"');
    const terms = renderPolicy({}, "policy_terms", "/s/bag-house");
    expect(terms).toContain('href="/s/bag-house/policies/shipping"');
    expect(terms).toContain('href="/s/bag-house/policies/returns"');
    // The merchant's own links: a page of the store gets the base, another
    // site (even written //host) and a phone number stay as written.
    const own = renderPolicy(
      { body_md_i18n: { en: "See [our bags](/products), [this](//example.com) or [call](tel:+9647700000000)." } },
      "policy_shipping",
      "/s/bag-house",
    );
    expect(own).toContain('href="/s/bag-house/products"');
    expect(own).toContain('href="//example.com"');
    expect(own).toContain('href="tel:+9647700000000"');
  });

  it("sends no shopper to /contact while the store has no way to be reached", () => {
    // No number and no email: the store's own contact page offers no
    // channel either (its card shows with the WhatsApp it offers), and
    // without a builder config /contact is the pre-builder page (English,
    // with reply times nobody set). The policy says nothing of reaching
    // the shop, and the heading over that line goes with it.
    const noNumber = {
      id: "t1",
      business_name: "Bag House",
      slug: "bag-house",
      status: "active" as const,
      branding: {},
    };
    // The rendered config, as the storefront hands it over: pages included.
    type Config = (NonNullable<SectionTenant["store_config_v2"]> & { pages?: PageConfig[] }) | null;
    const policy = (page_id: "policy_shipping" | "policy_returns" | "policy_privacy" | "policy_terms", config: Config) =>
      renderToStaticMarkup(
        <StoreBaseProvider base="/s/bag-house">
          {React.createElement(policy_content.render, {
            props: policy_content.defaultProps,
            ctx: {
              ...renderCtx,
              tenant: toSectionTenant({ ...noNumber, store_config_v2: config }),
              runtime: { ...runtime, page_id },
            },
          } as never)}
        </StoreBaseProvider>,
      );
    const seededContact: PageConfig = {
      page_id: "contact",
      sections: [{ id: "c1", type: "faq_contact_split", enabled: true, base: {} }],
    };
    const configs: Config[] = [
      { commerce: {}, enabled_locales: ["en"], pages: [seededContact] },
      { commerce: {}, enabled_locales: ["en"], pages: [{ ...seededContact, sections: [] }] },
      // A number the storefront cannot dial is no number.
      { commerce: { whatsapp_number: "07700000000" }, enabled_locales: ["en"], pages: [seededContact] },
      { commerce: {}, enabled_locales: ["en"], pages: [] },
      { commerce: {}, enabled_locales: ["en"] },
      null,
    ];
    for (const page_id of ["policy_shipping", "policy_returns", "policy_privacy", "policy_terms"] as const) {
      for (const config of configs) {
        expect(policy(page_id, config), `${page_id} ${JSON.stringify(config?.pages)}`).not.toContain("/contact");
      }
      // The email, when the shop gave one, is the way to reach it.
      const withEmail = policy(page_id, { commerce: { socials: { email: "hi@bag.iq" } }, enabled_locales: ["en"], pages: [seededContact] });
      expect(withEmail, page_id).toContain('href="mailto:hi@bag.iq"');
      expect(withEmail, page_id).not.toContain("/contact");
    }
  });

  it("shows the built policy on a policy page with no sections, through the same validation as any section", () => {
    // RenderPage drops a section whose props fail the schema, so the
    // section a page with no sections shows must pass it.
    for (const [page_id, heading] of [
      ["policy_shipping", "Shipping &amp; delivery"],
      ["policy_returns", "Returns policy"],
      ["policy_privacy", "Privacy policy"],
      ["policy_terms", "Terms &amp; conditions"],
    ] as const) {
      const html = renderToStaticMarkup(
        <StoreBaseProvider base="">
          <RenderPage
            page={withBuiltPolicy({ page_id, sections: [] })}
            runtime={{ ...runtime, page_id }}
            renderCtx={{ ...renderCtx, tenant: shop } as never}
          />
        </StoreBaseProvider>,
      );
      expect(html).toContain('data-section-type="policy_content"');
      expect(html).toMatch(new RegExp(`<h1[^>]*>${heading}</h1>`));
    }
  });

  it("reads a malformed accept stamp as unset instead of dropping the section", () => {
    const parsed = policy_content.schema.safeParse({ ...policy_content.defaultProps, reviewed_at: 5 });
    expect(parsed.success).toBe(true);
    expect(parsed.data?.reviewed_at).toBeUndefined();
  });
});

describe("search_results_grid (P0-7 partial)", () => {
  it("renders a GET search form and localised card copy", () => {
    const Render = search_results_grid.render;
    const html = renderToStaticMarkup(
      React.createElement(
        StoreBaseProvider,
        { base: "/s/demo", children: null },
        React.createElement(Render, {
          props: search_results_grid.defaultProps,
          ctx: {
            ...renderCtx,
            runtime: { ...runtime, locale: "ar" },
            products: [baseProduct],
          },
        } as never),
      ),
    );
    expect(html).toContain('action="/s/demo/search"');
    expect(html).toContain('name="q"');
    expect(html).toContain("اشترِ الآن");
    expect(html).not.toContain("Buy Now");
  });
});
