// =====================================================================
// Overlay sections (sticky bar, exit-intent) must not be wrapped in the
// `content-visibility: auto` lazy boundary: containment turns the wrapper
// into the containing block for `position: fixed`, so the bar renders
// inside the section box (off-screen) instead of pinned to the viewport.
// The same goes for a section that is content and pins one part of itself
// (a product page's buy bar). Until both said so, the basket bar of seven
// store looks sat out of sight on the home page, and so did the buy bar on
// the product pages of the looks that have no other.
// Static-markup renders on purpose: no extra test deps, and the wrapper
// attributes under test are all server-emitted.
// =====================================================================

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { RenderPage } from "./RenderSection";
import { getSection } from "./_registry";
import { StoreBaseProvider } from "./helpers/store-context";
import "./index";
import trust_strip from "./trust_strip";
import sticky_cta_bar from "./sticky_cta_bar";
import exit_intent_offer from "./exit_intent_offer";
import countdown_announcement from "./countdown_announcement";
import checkout_form from "./checkout_form";
import pdp_add_to_cart from "./pdp_add_to_cart";
import pdp_buy_box from "./pdp_buy_box";

const runtime = {
  page_id: "product" as const,
  breakpoint: "mobile" as const,
  locale: "en" as const,
  audience_segments: [],
  ab_test_arms: {},
  now: new Date("2026-05-15T00:00:00Z"),
};
const renderCtx = { tenant: {} as never, runtime, products: [], categories: [] };

function section(id: string, type: string, base: unknown) {
  return { id, type, enabled: true, base } as never;
}

function renderPage(sections: unknown[], base = ""): string {
  return renderToStaticMarkup(
    React.createElement(
      StoreBaseProvider,
      { base, children: null },
      React.createElement(RenderPage, {
        page: { page_id: "product", sections },
        runtime,
        renderCtx,
      } as never),
    ),
  );
}

describe("overlay sections bypass the lazy boundary", () => {
  it("flags the two viewport-anchored sections", () => {
    expect(getSection("sticky_cta_bar")?.overlay).toBe(true);
    expect(getSection("exit_intent_offer")?.overlay).toBe(true);
    expect(exit_intent_offer.overlay).toBe(true);
    expect(getSection("trust_strip")?.overlay).toBeUndefined();
  });

  it("renders a below-the-fold sticky bar outside LazySection", () => {
    const html = renderPage([
      section("a", "trust_strip", trust_strip.defaultProps),
      section("b", "trust_strip", trust_strip.defaultProps),
      section("c", "trust_strip", trust_strip.defaultProps),
      section("bar", "sticky_cta_bar", sticky_cta_bar.defaultProps),
    ]);
    // Third trust strip (index 2) is lazy — the mechanism still works.
    expect(html).toContain('data-lazy-for="c"');
    // The bar (index 3) is not, and carries the overlay marker the
    // storefront reveal script uses to skip it.
    expect(html).not.toContain('data-lazy-for="bar"');
    expect(html).toMatch(/data-section-id="bar"[^>]*data-section-overlay="true"/);
  });
});

describe("sections that pin a part of themselves bypass it too", () => {
  /** The section files that draw something fixed to the screen without
   *  moving it to the end of the page first (createPortal). */
  const drawsFixed = readdirSync(__dirname)
    .filter((file) => file.endsWith(".client.tsx"))
    .filter((file) => {
      const source = readFileSync(join(__dirname, file), "utf8");
      return /["'`\s]fixed (?:inset|bottom|top)/.test(source) && !source.includes("createPortal");
    })
    .map((file) => file.replace(".client.tsx", ""));

  it.each(drawsFixed)("%s says that it draws something fixed to the screen", (type) => {
    const def = getSection(type);
    expect(def?.overlay === true || def?.pinnedPart === true).toBe(true);
  });

  it("finds the bars we know", () => {
    expect(drawsFixed).toEqual(
      expect.arrayContaining(["ask_pill", "booking_bar", "cart_bar", "pdp_add_to_cart", "pdp_buy_box", "sticky_cta_bar"]),
    );
  });

  it("renders a below-the-fold buy section outside LazySection, marked for the reveal and still a block of the page", () => {
    const html = renderPage([
      section("a", "trust_strip", trust_strip.defaultProps),
      section("b", "trust_strip", trust_strip.defaultProps),
      section("buy", "pdp_add_to_cart", pdp_add_to_cart.defaultProps),
      section("c", "trust_strip", trust_strip.defaultProps),
    ]);
    expect(html).toContain('data-lazy-for="c"');
    expect(html).not.toContain('data-lazy-for="buy"');
    expect(html).toMatch(/data-section-id="buy"[^>]*data-section-pinned-part="true"/);
    expect(html).not.toMatch(/data-section-id="buy"[^>]*data-section-overlay/);
  });

  it("counts the checkout form's order bar, which lives in a file of its own", () => {
    const html = renderPage([
      section("a", "trust_strip", trust_strip.defaultProps),
      section("b", "trust_strip", trust_strip.defaultProps),
      section("c", "trust_strip", trust_strip.defaultProps),
      section("form", "checkout_form", checkout_form.defaultProps),
    ]);
    expect(html).toContain('data-lazy-for="c"');
    expect(html).not.toContain('data-lazy-for="form"');
    expect(html).toMatch(/data-section-id="form"[^>]*data-section-pinned-part="true"/);
  });

  it("leaves no box behind for a section it cannot draw", () => {
    const html = renderPage([
      section("a", "trust_strip", trust_strip.defaultProps),
      section("b", "trust_strip", trust_strip.defaultProps),
      section("gone", "not_a_section", {}),
    ]);
    expect(html).not.toContain('data-lazy-for="gone"');
  });
});

describe("one order bar at the bottom of the screen", () => {
  const product = {
    id: "p1",
    slug: "p1",
    name: "Oud",
    price: 25000,
    compare_at_price: null,
    images: [],
    stock_quantity: 5,
    variants: [],
  };
  const buyPage = (type: string, base: unknown, ...rest: unknown[]) =>
    renderToStaticMarkup(
      React.createElement(
        StoreBaseProvider,
        { base: "", children: null },
        React.createElement(RenderPage, {
          page: { page_id: "product", sections: [section("buy", type, base), ...rest] },
          runtime,
          renderCtx: { ...renderCtx, product },
        } as never),
      ),
    );
  const bar = section("bar", "sticky_cta_bar", { ...sticky_cta_bar.defaultProps, primary_href: "/cart" });

  it.each([
    ["pdp_add_to_cart", pdp_add_to_cart.defaultProps],
    ["pdp_buy_box", pdp_buy_box.defaultProps],
  ])("%s pins its own button, and leaves it out where the page has the sticky bar", (type, base) => {
    const pinned = /class="fixed (?:inset-x-0 )?bottom-0/g;
    expect(buyPage(type, base).match(pinned) ?? []).toHaveLength(1);
    const both = buyPage(type, base, bar);
    expect(both).toContain('role="region"');
    expect(both.slice(0, both.indexOf('data-section-id="bar"'))).not.toMatch(pinned);
  });
});

describe("sticky_cta_bar primary kinds", () => {
  it("link kind renders a store-prefixed anchor, never a button inside an anchor", () => {
    const html = renderPage(
      [
        section("bar", "sticky_cta_bar", {
          ...sticky_cta_bar.defaultProps,
          primary_href: "/cart",
          primary_label_i18n: { en: "Your cart", ar: "سلتك" },
        }),
      ],
      "/s/demo",
    );
    expect(html).toContain('href="/s/demo/cart"');
    expect(html).not.toMatch(/<a[^>]*>\s*<button/);
    // Safe-area padding for the iPhone home indicator.
    expect(html).toContain("env(safe-area-inset-bottom)");
  });

  it("a link to the checkout waits for the cart, which is still empty on the server, and a store with no number has no bar meanwhile", () => {
    // The tenant here has no WhatsApp or call number to show alone
    // (_cart-copy.test.tsx draws the bar's WhatsApp for a store that has one).
    const html = renderPage(
      [section("bar", "sticky_cta_bar", sticky_cta_bar.defaultProps)],
      "/s/demo",
    );
    expect(html).toMatch(/data-section-id="bar"/);
    expect(html).not.toContain("/checkout");
    expect(html).not.toContain('role="region"');
  });

  it("scroll_to_form kind renders a button instead of a link", () => {
    const html = renderPage(
      [
        section("bar", "sticky_cta_bar", {
          ...sticky_cta_bar.defaultProps,
          primary_kind: "scroll_to_form",
          primary_label_i18n: { en: "Order now", ar: "اطلب الآن" },
        }),
      ],
      "/s/demo",
    );
    expect(html).not.toContain('href="/s/demo/checkout"');
    expect(html).toMatch(/<button[^>]*type="button"[^>]*>[^<]*Order now/);
  });
});

describe("countdown_announcement reads hours → minutes → seconds in LTR", () => {
  it("emits the unit labels in reading order", () => {
    const html = renderPage([
      // A clock draws only for a real end time (helpers/countdown.ts).
      section("cd", "countdown_announcement", {
        ...countdown_announcement.defaultProps,
        ends_at: "2026-06-01T00:00:00Z",
      }),
    ]);
    expect(html.indexOf("Hours")).toBeGreaterThan(-1);
    expect(html.indexOf("Hours")).toBeLessThan(html.indexOf("Mins"));
    expect(html.indexOf("Mins")).toBeLessThan(html.indexOf("Secs"));
  });
});
