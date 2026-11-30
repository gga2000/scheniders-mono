// A page the merchant left with no sections shows shoppers the sections
// the store fills it with (withDefaultSections: the built policy, the
// checkout, cart, tracking and thank-you sections), and the editor preview
// renders those as stand-ins: they are not in the page config, so the
// preview must not offer them for selecting or editing.

import { describe, expect, it } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { RenderSection } from "./RenderSection";
import { getSection } from "./_registry";
import { StoreBaseProvider } from "./helpers/store-context";
import { hasDefaultSections, withDefaultSections } from "./default-pages";
import order_confirmation from "./order_confirmation";

const runtime = {
  page_id: "checkout_success" as const,
  breakpoint: "mobile" as const,
  locale: "en" as const,
  audience_segments: [],
  ab_test_arms: {},
  now: new Date("2026-11-30T00:00:00Z"),
};

const tenant = { id: "tenant-1", business_name: "Shop" };

describe("withDefaultSections", () => {
  it("gives a thank-you page with no sections the order confirmation with its defaults", () => {
    const page = withDefaultSections({ page_id: "checkout_success", sections: [], meta: { noindex: true } });
    expect(page.meta).toEqual({ noindex: true });
    expect(page.sections).toHaveLength(1);
    const [section] = page.sections;
    expect(section?.type).toBe("order_confirmation");
    expect(section?.enabled).toBe(true);
    expect(order_confirmation.schema.safeParse(section?.base).success).toBe(true);
  });

  it("gives the checkout, cart and tracking pages the sections shoppers order and track with", () => {
    const expected = {
      checkout: ["checkout_form", "checkout_order_summary"],
      cart: ["cart_line_items", "cart_summary"],
      track: ["order_tracker"],
    } as const;
    for (const [pageId, types] of Object.entries(expected) as [keyof typeof expected, readonly string[]][]) {
      const page = withDefaultSections({ page_id: pageId, sections: [] });
      expect(page.sections.map((s) => s.type)).toEqual(types);
      for (const section of page.sections) {
        // The store drops a section its schema refuses: each must render.
        expect(getSection(section.type)?.schema.safeParse(section.base).success).toBe(true);
        expect(section.enabled).toBe(true);
      }
      expect(new Set(page.sections.map((s) => s.id)).size).toBe(page.sections.length);
    }
  });

  it("gives a policy page with no sections the policy built from the shop's settings", () => {
    const page = withDefaultSections({ page_id: "policy_returns", sections: [] });
    expect(page.sections.map((s) => s.type)).toEqual(["policy_content"]);
  });

  it("leaves a page with sections, and any other page, as it is", () => {
    const built = { page_id: "checkout_success" as const, sections: [{ id: "a", type: "product_grid", enabled: false, base: {} }] };
    expect(withDefaultSections(built)).toBe(built);
    const empty = { page_id: "about" as const, sections: [] };
    expect(withDefaultSections(empty)).toBe(empty);
  });

  it("names the pages it fills", () => {
    expect(hasDefaultSections("checkout_success")).toBe(true);
    expect(hasDefaultSections("checkout")).toBe(true);
    expect(hasDefaultSections("cart")).toBe(true);
    expect(hasDefaultSections("track")).toBe(true);
    expect(hasDefaultSections("policy_privacy")).toBe(true);
    expect(hasDefaultSections("about")).toBe(false);
    expect(hasDefaultSections("contact")).toBe(false);
  });
});

describe("RenderSection standIn", () => {
  const [standIn] = withDefaultSections({ page_id: "checkout_success", sections: [] }).sections;

  function render(props: { standIn?: boolean }): string {
    if (!standIn) throw new Error("the thank-you page has a default section");
    return renderToStaticMarkup(
      React.createElement(
        StoreBaseProvider,
        { base: "", children: null },
        React.createElement(RenderSection, {
          instance: standIn,
          runtime,
          renderCtx: { tenant: tenant as never, products: [], categories: [] },
          ...props,
        }),
      ),
    );
  }

  it("shows the section without the hook the editor selects and edits sections by", () => {
    const html = render({ standIn: true });
    expect(html).toContain("Thank you for your order");
    expect(html).toContain('data-section-stand-in="true"');
    expect(html).not.toContain("data-section-id");
  });

  it("keeps the hook on a section of the page", () => {
    const html = render({});
    expect(html).toContain(`data-section-id="${standIn?.id}"`);
    expect(html).not.toContain("data-section-stand-in");
  });
});
