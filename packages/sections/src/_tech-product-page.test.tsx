// @vitest-environment jsdom
// =====================================================================
// The product page of the tech looks (looks/t2)
// =====================================================================
// Everything the merchant fills in the product editor has to reach the
// shopper: the short description, the making time, the shaped description,
// the notes with their photos, the shop's own parts under the names he gave
// them, and the quantity prices.
// =====================================================================

import { createElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import { StoreBaseProvider } from "./helpers/store-context";
import { useCart } from "./helpers/cart-store";
import product_facts from "./looks/t2/product_facts";
import pdp_add_to_cart from "./pdp_add_to_cart";
import pdp_info_block from "./pdp_info_block";
import { fixtureTenant } from "./_pdp-fixtures";
import type { Product } from "./types";

const DRILL: Product = {
  id: "drill",
  slug: "drill",
  name: "دريل دقاق",
  price: 50000,
  stock_quantity: 40,
  reserved_quantity: 0,
  is_archived: false,
  image_url: "https://shop.supabase.co/drill.jpg",
} as Product;

afterEach(() => {
  cleanup();
  useCart.getState().clearCart();
});

function draw<P>(def: SectionDefinition<P>, over: Partial<Product>, props: Partial<NoInfer<P>> = {}) {
  const ctx = {
    tenant: fixtureTenant,
    products: [],
    categories: [],
    product: { ...DRILL, ...over },
    runtime: { page_id: "product", breakpoint: "mobile", locale: "ar", audience_segments: [], ab_test_arms: {}, now: new Date("2026-12-25T00:00:00Z") },
  } as unknown as SectionRenderContext;
  return render(<StoreBaseProvider base="">{createElement(def.render, { props: { ...def.defaultProps, ...props }, ctx })}</StoreBaseProvider>).container;
}

describe("the title block", () => {
  it("says the short description, and the making time instead of a stock count", () => {
    const made = { short_description: "يثقب الحديد والخشب", made_to_order: true, lead_days_min: 3, lead_days_max: 5, stock_quantity: 2 };
    const page = draw(pdp_info_block, made, { look: "plain" });
    expect(page.querySelector("[data-pdp-short]")?.textContent).toBe("يثقب الحديد والخشب");
    expect(page.querySelector("[data-pdp-lead]")?.textContent).toBe("تنصنع خلال 3 إلى 5 أيام");
    expect(page.textContent).not.toContain("باقي");
  });

  it("adds nothing for a product without them", () => {
    const page = draw(pdp_info_block, { stock_quantity: 2 }, { look: "plain" });
    expect(page.querySelector("[data-pdp-short],[data-pdp-lead]")).toBeNull();
    expect(page.textContent).toContain("باقي 2 بس");
  });
});

describe("the words and facts", () => {
  it("draws the headings, lists and links the merchant wrote", () => {
    const page = draw(product_facts, {
      description: "شنو بيه\n• سرعتين",
      description_rich: [
        { kind: "heading", runs: [{ text: "شنو بيه" }] },
        { kind: "list", ordered: false, items: [[{ text: "سرعتين", marks: ["strong"] }]] },
        { kind: "text", runs: [{ text: "الدليل", href: "https://example.com" }] },
      ],
    });
    expect(page.querySelector("h3")?.textContent).toBe("شنو بيه");
    expect(page.querySelector("ul li strong")?.textContent).toBe("سرعتين");
    expect(page.querySelector("a")?.getAttribute("rel")).toContain("noopener");
  });

  it("puts the shop's own parts where the owner put them, under his names", () => {
    const page = draw(product_facts, {
      description: "وصف",
      description_title: "عن الجهاز",
      feature_cards: [{ title: "ويا الجنطة", body: "أربع بريمات للحديد وأربعة للخشب، ومفتاح للراس، وشاحن سريع", image_url: "https://shop.supabase.co/bag.jpg" }],
      feature_cards_title: "بالعلبة",
      page_parts: [
        { id: "a", kind: "fixed", name: "الضمان", text: "سنة كاملة", at: "top" },
        { id: "b", kind: "list", name: "ينفع لشنو", items: ["حديد", "خشب"], at: "description" },
        { id: "c", kind: "table", name: "القياسات", rows: [["البريمة", "العمق"], ["6", "40"]], at: "end" },
      ],
    });
    expect([...page.querySelectorAll("h2")].map((h) => h.textContent)).toEqual(["الضمان", "عن الجهاز", "ينفع لشنو", "بالعلبة", "القياسات"]);
    expect(page.querySelector("li img")?.getAttribute("src")).toContain("bag.jpg");
    expect([...page.querySelectorAll("th")].map((c) => c.textContent)).toEqual(["البريمة", "العمق"]);
  });

  it("keeps a note's photo on a product without facts, and reads a short card without one as a fact", () => {
    const page = draw(product_facts, {
      feature_cards: [
        { title: "التركيب", body: "نوصله ونركّبه بنفس اليوم.", image_url: "https://shop.supabase.co/fit.jpg" },
        { title: "الضمان", body: "سنة ويا الصيانة." },
        { title: "البطارية", body: "5000 ملي أمبير" },
        { title: "شنطة هدية", body: "", image_url: "https://shop.supabase.co/bag.jpg" },
      ],
    });
    expect([...page.querySelectorAll("dt")].map((d) => d.textContent)).toEqual(["البطارية"]);
    expect([...page.querySelectorAll("li h3")].map((h) => h.textContent)).toEqual(["التركيب", "الضمان", "شنطة هدية"]);
    expect([...page.querySelectorAll("li img")].map((i) => decodeURIComponent(i.getAttribute("src") ?? ""))).toEqual([expect.stringContaining("fit.jpg"), expect.stringContaining("bag.jpg")]);
  });

  it("leaves out a brand filed under «other»", () => {
    const def = { id: "d", key: "brand", name_i18n: { ar: "الماركة", en: "Brand" } };
    const brand = (value: string, ar: string, en: string) => ({ kind: "enum", def, option: { value, label_i18n: { ar, en } } }) as unknown as NonNullable<Product["attributes"]>[number];
    expect(draw(product_facts, { attributes: [brand("other", "غيرها", "Other")] }).innerHTML).toBe("");
    cleanup();
    // The same handle for an answer that says something stays.
    expect(draw(product_facts, { attributes: [brand("other", "باقي المحافظات", "Other governorates")] }).textContent).toContain("باقي المحافظات");
  });

  it("shows a product that has only the shop's own parts, and nothing for one with none", () => {
    expect(draw(product_facts, { page_parts: [{ id: "a", kind: "fixed", name: "الضمان", text: "سنة", at: "end" }] }).textContent).toContain("سنة");
    cleanup();
    expect(draw(product_facts, {}).innerHTML).toBe("");
  });
});

describe("the button", () => {
  const price_tiers = [{ min_quantity: 3, max_quantity: null, price: 40000 }];

  it("offers the quantity prices, and puts the picked one in the cart", async () => {
    draw(pdp_add_to_cart, { price_tiers }, { show_price_breaks: true });
    fireEvent.click(await screen.findByRole("radio", { name: /3 قطع/ }));
    fireEvent.click(screen.getAllByRole("button", { name: /ضيف للسلة|أضف للسلة/ })[0]);
    expect(useCart.getState().items[0]).toMatchObject({ quantity: 3, price: 40000 });
  });

  it("says what the bar does before its price, whichever way the shopper reads", () => {
    const bar = draw(pdp_add_to_cart, {}).querySelector(".fixed button > .\\[unicode-bidi\\:plaintext\\]");
    expect(bar?.textContent).toMatch(/^\D+ — 50,000/);
  });

  it("draws no price cards without quantity prices, or while the switch is off", async () => {
    draw(pdp_add_to_cart, {}, { show_price_breaks: true });
    cleanup();
    draw(pdp_add_to_cart, { price_tiers });
    await Promise.resolve();
    expect(screen.queryByRole("radio")).toBeNull();
  });
});
