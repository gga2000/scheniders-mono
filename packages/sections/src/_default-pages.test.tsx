// A page the merchant left with no sections shows shoppers the sections
// the store fills it with (withDefaultSections: the built policy, the
// product's photos and its buy box, the checkout, cart, tracking and
// thank-you sections, and on the contact and FAQ pages the store's own
// questions, answered from its settings, with its own WhatsApp), and the
// editor preview renders those as stand-ins: they are not in the page
// config, so the preview must not offer them for selecting or editing. The
// pre-builder contact and FAQ pages told every shop's shoppers "We reply in
// under 15 min" and gave them an email, hours and a city no merchant set;
// the pre-builder product page told them "Delivered in 24h".

import { describe, expect, it } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyStoreConfigV2, type PageConfig, type StoreCommerceConfig } from "@scheniders/shared";
import { runHealthChecks } from "@scheniders/shared/health-rules";

import { RenderPage, RenderSection } from "./RenderSection";
import { getSection } from "./_registry";
import { StoreBaseProvider } from "./helpers/store-context";
import { hasDefaultSections, withDefaultSections } from "./default-pages";
import faq_contact_split from "./faq_contact_split";
import order_confirmation from "./order_confirmation";
import { plainProduct } from "./_pdp-fixtures";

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

  it("fills an empty checkout with no pill the shop never wrote: no secure order, no verified seller", () => {
    const page = withDefaultSections({ page_id: "checkout", sections: [] });
    expect(JSON.stringify(page.sections.map((s) => s.base))).not.toMatch(/موثّق|verified seller|طلب آمن|secure order/i);
  });

  it("gives a contact or FAQ page with no sections the store's own questions", () => {
    const expected = { contact: ["faq_contact_split"], faq: ["faq_accordion"] } as const;
    for (const [pageId, types] of Object.entries(expected) as [keyof typeof expected, readonly string[]][]) {
      const page = withDefaultSections({ page_id: pageId, sections: [], meta: { noindex: true } });
      expect(page.sections.map((s) => s.type)).toEqual(types);
      for (const section of page.sections) {
        // The store drops a section its schema refuses: each must render.
        expect(getSection(section.type)?.schema.safeParse(section.base).success).toBe(true);
        expect(section.enabled).toBe(true);
      }
      // The page's own SEO settings still apply.
      expect(page.meta).toEqual({ noindex: true });
    }
  });

  it("gives a product page with no sections the product's photos and its buy box", () => {
    const page = withDefaultSections({ page_id: "product", sections: [], meta: { noindex: true } });
    expect(page.sections.map((s) => s.type)).toEqual(["pdp_gallery", "pdp_buy_box"]);
    for (const section of page.sections) {
      // The store drops a section its schema refuses: each must render.
      expect(getSection(section.type)?.schema.safeParse(section.base).success).toBe(true);
      expect(section.enabled).toBe(true);
    }
    expect(new Set(page.sections.map((s) => s.id)).size).toBe(page.sections.length);
    expect(page.meta).toEqual({ noindex: true });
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

  it("keeps the merchant's own sections, hidden ones included", () => {
    const page: PageConfig = {
      page_id: "contact",
      sections: [{ id: "a", type: "faq_accordion", enabled: false, base: {} }],
    };
    expect(withDefaultSections(page)).toBe(page);
  });

  it("leaves any other page as it is", () => {
    // An about page is the shop's own story: nothing stands in for it.
    for (const pageId of ["about", "home"] as const) {
      const page: PageConfig = { page_id: pageId, sections: [] };
      expect(withDefaultSections(page)).toBe(page);
    }
  });

  it("names the pages it fills", () => {
    expect(hasDefaultSections("checkout_success")).toBe(true);
    expect(hasDefaultSections("checkout")).toBe(true);
    expect(hasDefaultSections("cart")).toBe(true);
    expect(hasDefaultSections("track")).toBe(true);
    expect(hasDefaultSections("product")).toBe(true);
    expect(hasDefaultSections("policy_privacy")).toBe(true);
    // The contact and FAQ pages show the store's own questions.
    expect(hasDefaultSections("contact")).toBe(true);
    expect(hasDefaultSections("faq")).toBe(true);
    expect(hasDefaultSections("about")).toBe(false);
    expect(hasDefaultSections("home")).toBe(false);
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

describe("the contact page of a store that left it empty", () => {
  const contactRuntime = {
    page_id: "contact" as const,
    breakpoint: "mobile" as const,
    locale: "ar" as const,
    audience_segments: [],
    ab_test_arms: {},
    now: new Date("2026-11-30T09:00:00Z"),
  };

  function contactPage(
    commerce: Record<string, unknown>,
    page: PageConfig = withDefaultSections({ page_id: "contact", sections: [] }),
    locale: "ar" | "en" = "ar",
  ): string {
    const shop = { id: "t1", business_name: "متجر العطور", store_config_v2: { commerce } };
    const pageRuntime = { ...contactRuntime, locale };
    return renderToStaticMarkup(
      <StoreBaseProvider base="/s/shop">
        <RenderPage
          page={page}
          runtime={pageRuntime}
          renderCtx={{ tenant: shop, runtime: pageRuntime, products: [], categories: [] } as never}
        />
      </StoreBaseProvider>,
    );
  }

  it("leads with the store's questions and gives the shop's own WhatsApp", () => {
    const html = contactPage({ whatsapp_number: "07802301677" });
    expect(html).toMatch(/<h1[^>]*>الأسئلة الأكثر شيوعاً<\/h1>/);
    expect(html).toContain('href="https://wa.me/9647802301677"');
    // Delivery time: none set, so the question is left out.
    expect(html).not.toContain("شكد يطول التوصيل؟");
  });

  it("answers the delivery question from the times the shop set", () => {
    const html = contactPage({
      whatsapp_number: "07802301677",
      delivery_promise: { baghdad_hours: 24, provinces_hours: 72 },
    });
    expect(html).toContain("شكد يطول التوصيل؟");
    expect(html).toContain("بغداد خلال يوم واحد، وباقي المحافظات خلال 3 أيام.");
  });

  it("offers no WhatsApp a shop without a number cannot answer", () => {
    const html = contactPage({});
    expect(html).toMatch(/<h1[^>]*>الأسئلة الأكثر شيوعاً<\/h1>/);
    expect(html).not.toContain("wa.me");
  });

  it("asks, answers and offers the shop's WhatsApp in the shopper's own voice", () => {
    const html = contactPage({ whatsapp_number: "07802301677" });
    for (const words of [
      "أجوبة أكثر الأسئلة اللي توصلنا",
      "أكدر أدفع عند الاستلام؟",
      "إي، تدفع نقداً للمندوب لما يوصلك الطلب، بكل محافظات العراق.",
      // A returns question: answered from the shop's settings, here how a
      // problem is sorted out, since it set no return window.
      "أكدر أبدّل أو أرجّع الطلب؟",
      "إذا وصلك طلب بيه مشكلة أو مو مثل ما طلبت، راسلنا ونتفاهم وياك على الحل.",
      "عندك سؤال؟",
      "راسلنا واتساب",
    ]) {
      expect(html).toContain(words);
    }
    expect(html).not.toMatch(/هل |نعم —|متاح|استفسار|التواصل على واتساب|أجوبة لأسئلتكم/);
  });

  it("says nothing of WhatsApp, in either language, while the shop has no number", () => {
    // «اكتبلنا سؤالك على واتساب» over no button sends the shopper to a
    // chat the shop does not have; the questions stand on their own.
    expect(contactPage({})).not.toContain("واتساب");
    expect(contactPage({}, undefined, "en")).not.toContain("WhatsApp");
    // A number the storefront cannot dial is no number.
    expect(contactPage({ whatsapp_number: "07700000000" })).not.toContain("واتساب");
  });

  it("leaves out a stored card that offers WhatsApp, in either layout, until the shop has a number", () => {
    for (const layout of ["cards", "ledger"] as const) {
      const page: PageConfig = {
        page_id: "contact",
        sections: [
          {
            id: "c1",
            type: "faq_contact_split",
            enabled: true,
            base: {
              ...faq_contact_split.defaultProps,
              layout,
              contact: {
                ...faq_contact_split.defaultProps.contact,
                title_i18n: { ar: "عندك سؤال؟" },
                sub_i18n: { ar: "راسلنا على واتساب" },
                cta_label_i18n: { ar: "راسلنا على واتساب" },
              },
            },
          },
        ],
      };
      const without = contactPage({}, page);
      expect(without, layout).toMatch(/<h1[^>]*>الأسئلة الأكثر شيوعاً<\/h1>/);
      expect(without, layout).not.toContain("عندك سؤال؟");
      expect(without, layout).not.toContain("واتساب");
      const withNumber = contactPage({ whatsapp_number: "07802301677" }, page);
      expect(withNumber, layout).toContain("عندك سؤال؟");
      expect(withNumber, layout).toContain('href="https://wa.me/9647802301677"');
    }
  });
});

describe("the FAQ page of a store that left it empty", () => {
  const faqRuntime = {
    page_id: "faq" as const,
    breakpoint: "mobile" as const,
    locale: "ar" as const,
    audience_segments: [],
    ab_test_arms: {},
    now: new Date("2026-11-30T09:00:00Z"),
  };

  function faqPage(commerce: Record<string, unknown>): string {
    const shop = { id: "t1", business_name: "متجر العطور", store_config_v2: { commerce } };
    return renderToStaticMarkup(
      <StoreBaseProvider base="/s/shop">
        <RenderPage
          page={withDefaultSections({ page_id: "faq", sections: [] })}
          runtime={faqRuntime}
          renderCtx={{ tenant: shop, runtime: faqRuntime, products: [], categories: [] } as never}
        />
      </StoreBaseProvider>,
    );
  }

  it("asks in the shopper's voice, the first question open", () => {
    const html = faqPage({});
    expect(html).toContain("أكدر أدفع عند الاستلام؟");
    expect(html).toContain("إي، تدفع نقداً للمندوب لما يوصلك الطلب، بكل محافظات العراق.");
    expect(html).toContain("شنو سياسة الإرجاع؟");
    expect(html).not.toMatch(/هل |نعم —|متاح|ما هي|كم تستغرق/);
  });

  it("asks how long delivery takes only once the shop set a delivery time, in its words", () => {
    expect(faqPage({})).not.toContain("شكد يطول التوصيل؟");
    const html = faqPage({ delivery_promise: { baghdad_hours: 24, provinces_hours: 72 } });
    expect(html).toContain("شكد يطول التوصيل؟");
    expect(html).toContain("بغداد خلال يوم واحد، وباقي المحافظات خلال 3 أيام.");
  });
});

describe("the product page of a store that left it empty", () => {
  const productRuntime = {
    page_id: "product" as const,
    breakpoint: "mobile" as const,
    locale: "ar" as const,
    audience_segments: [],
    ab_test_arms: {},
    now: new Date("2026-11-30T09:00:00Z"),
  };

  /** What a shopper finds on a product page with no sections, and what
   *  store health says of its delivery time. */
  function visit(commerce: StoreCommerceConfig | undefined) {
    const cfg = emptyStoreConfigV2();
    cfg.default_locale = "ar";
    cfg.commerce = commerce;
    const product = cfg.pages.find((p) => p.page_id === "product");
    if (!product) throw new Error("no product page");
    product.sections = [];
    const shop = { id: "t1", business_name: "متجر العطور", store_config_v2: { commerce } };
    const html = renderToStaticMarkup(
      <StoreBaseProvider base="/s/shop">
        <RenderPage
          page={withDefaultSections(product)}
          runtime={productRuntime}
          renderCtx={{ tenant: shop, runtime: productRuntime, products: [], categories: [], product: plainProduct } as never}
        />
      </StoreBaseProvider>,
    );
    const check = runHealthChecks(cfg).checks.find((c) => c.id === "pdp_has_delivery_promise");
    return { html, delivery: check?.status };
  }

  it("shows the product and the button that buys it", () => {
    const { html } = visit(undefined);
    expect(html).toContain(plainProduct.name);
    expect(html).toContain(String(plainProduct.image_url));
    expect(html).toContain("أضف إلى السلة");
  });

  it("says the delivery time the shop set, and none before it sets one, as store health says", () => {
    const timed = visit({ delivery_promise: { baghdad_hours: 24, provinces_hours: 72 } });
    expect(timed.html).toContain("بغداد خلال يوم واحد، وباقي المحافظات خلال 3 أيام");
    expect(timed.delivery).toBe("pass");
    const untimed = visit(undefined);
    expect(untimed.html).not.toMatch(/يوصلك الطلب|بغداد خلال|المحافظات خلال/);
    expect(untimed.delivery).toBe("warn");
  });
});
