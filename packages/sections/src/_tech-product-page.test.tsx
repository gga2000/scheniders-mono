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
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import { StoreBaseProvider } from "./helpers/store-context";
import { useCart } from "./helpers/cart-store";
import { useVariantStore } from "./helpers/variant-store";
import { PRODUCT_PAGE_CSS } from "./looks/t2/page-skin";
import cart_line_items from "./cart_line_items";
import product_facts from "./looks/t2/product_facts";
import pdp_add_to_cart from "./pdp_add_to_cart";
import pdp_info_block from "./pdp_info_block";
import pdp_variants from "./pdp_variants";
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
  useVariantStore.setState({ selected: {}, picks: {}, preview: {}, pickers: {} });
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

  it("says how few are left, and leaves it to the picker for a product sold in sizes", () => {
    const few = { stock_quantity: 2 };
    expect(draw(pdp_info_block, few, { look: "plain" }).querySelector("[data-pdp-stock]")?.textContent).toBe("باقي 2 بس");
    cleanup();
    const variants = [{ id: "m", name: "M", stock_quantity: 9, reserved_quantity: 0, option_values: { القياس: "M" } }] as Product["variants"];
    expect(draw(pdp_info_block, { ...few, variants }, { look: "plain" }).querySelector("[data-pdp-stock]")).toBeNull();
  });

  it("draws every part the looks lay out: the name by its width, one tag for the sale, how few are left", () => {
    const page = draw(pdp_info_block, { compare_at_price: 80000, stock_quantity: 2, short_description: "يثقب الحديد والخشب" }, { look: "plain" });
    const rules = PRODUCT_PAGE_CSS.split("\n").filter((rule) => rule.startsWith("[data-pdp-info-plain]"));
    expect(rules.length).toBeGreaterThan(8);
    for (const rule of rules) expect(page.querySelector(rule.slice(0, rule.indexOf("{")).replace("::before", "")), rule).not.toBeNull();
    const width = (name: string) => Number(draw(pdp_info_block, { name }, { look: "plain" }).querySelector("h1")?.style.getPropertyValue("--name-ems"));
    expect(width("دريل دقاق 750 واط ويا حقيبة و 30 قطعة")).toBeGreaterThan(width("دريل") * 4);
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

describe("the add button", () => {
  const SIZES: Partial<Product> = {
    options: [
      { name: "اللون", option_type: "color", values: ["أصفر"] },
      { name: "المقاس", option_type: "size", values: ["10 ملم", "13 ملم"] },
    ],
    variants: ["10 ملم", "13 ملم"].map((size) => ({
      id: size,
      name: `أصفر / ${size}`,
      price: 60000,
      stock_quantity: 5,
      reserved_quantity: 0,
      option_values: { اللون: "أصفر", المقاس: size },
      image_url: `https://shop.supabase.co/${size}.jpg`,
    })) as Product["variants"],
  };
  const buttons = (name: string | RegExp) => screen.getAllByRole("button", { name, hidden: true });

  it("says the product went in, for a moment, and keeps the way to the cart beside it", () => {
    vi.useFakeTimers();
    draw(pdp_add_to_cart, {});
    expect(screen.queryByRole("link", { name: /شوف السلة/ })).toBeNull();
    fireEvent.click(buttons(/أضف للسلة/)[0]!);
    expect(buttons(/انضاف للسلة/)).not.toHaveLength(0);
    act(() => vi.advanceTimersByTime(2000));
    expect(screen.queryAllByRole("button", { name: /انضاف للسلة/, hidden: true })).toHaveLength(0);
    expect(screen.getByRole("link", { name: "شوف السلة (1)" }).getAttribute("href")).toBe("/cart");
    vi.useRealTimers();
  });

  it("asks for nothing once the product is sold out: no count, no way to pay, no bar", () => {
    // What the page's CSS puts away while the button is disabled.
    const away = PRODUCT_PAGE_CSS.split("\n").find((rule) => rule.includes("button:disabled)") && rule.endsWith("{display:none}"));
    const hidden = (page: Element) => [...page.querySelectorAll(String(away).replace(/\{.*$/, ""))].flatMap((el) => Object.keys((el as HTMLElement).dataset).filter((key) => key.startsWith("buy")));
    const props = { show_quantity_picker: true, note_i18n: { ar: "تدفع لما تستلم", en: "Pay when you receive" } };
    expect(hidden(draw(pdp_add_to_cart, {}, props))).toEqual([]);
    cleanup();
    expect(hidden(draw(pdp_add_to_cart, { stock_quantity: 0 }, props))).toEqual(["buyQuantity", "buyNote", "buyBar"]);
    expect(buttons(/نفد المخزون/)[0]).toHaveProperty("disabled", true);
  });

  it("has + on the left in an Arabic store, here and in the cart, as the looks' own cards do", () => {
    const [from, turned] = PRODUCT_PAGE_CSS.match(/^\[data-store-root\](:is\(:lang\(ar\)[^ ]*) (.*\[data-buy-quantity\].*)\{flex-direction:row-reverse\}$/m)?.slice(1) ?? [];
    expect(from).toContain(":lang(ckb)");
    useCart.getState().addItem({ product_id: "drill", variant_id: null, name: "دريل", variant_name: null, price: 50000, quantity: 1, image_url: null, base_price: 50000 });
    const page = draw(pdp_add_to_cart, {}, { show_quantity_picker: true });
    const cart = draw(cart_line_items, {});
    cart.dataset.sectionType = "cart_line_items";
    for (const steps of [page.querySelector("[data-buy-quantity] button")?.parentElement, cart.querySelector("[role=group] button")?.parentElement]) {
      expect(steps?.querySelectorAll("button")).toHaveLength(2);
      expect(steps?.matches(String(turned))).toBe(true);
    }
  });

  it("makes room for the pinned bar inside the store's own page, whose colour it is", () => {
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(72);
    const root = document.body.appendChild(document.createElement("div"));
    root.dataset.storeRoot = "";
    const ctx = { tenant: fixtureTenant, products: [], categories: [], product: DRILL, runtime: { page_id: "product", breakpoint: "mobile", locale: "ar", audience_segments: [], ab_test_arms: {}, now: new Date("2026-12-25T00:00:00Z") } } as unknown as SectionRenderContext;
    const { unmount } = render(<StoreBaseProvider base="">{createElement(pdp_add_to_cart.render, { props: pdp_add_to_cart.defaultProps, ctx })}</StoreBaseProvider>, { container: root });
    expect(root.style.paddingBottom).toBe("72px");
    expect(document.body.style.paddingBottom).toBe("");
    unmount();
    expect(root.style.paddingBottom).toBe("");
    root.remove();
    vi.restoreAllMocks();
  });

  it("keeps the pinned bar up until the whole button is in reach", () => {
    let share: (ratio: number) => void = () => undefined;
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(seen: (entries: { intersectionRatio: number }[]) => void) {
          share = (intersectionRatio) => act(() => seen([{ intersectionRatio }]));
        }
        observe() {}
        disconnect() {}
      },
    );
    const isUp = (page: Element) => page.querySelector("[data-buy-bar]")?.getAttribute("aria-hidden") !== "true";
    const page = draw(pdp_add_to_cart, {}, { sticky_on_mobile: true });
    share(0.3);
    expect(isUp(page)).toBe(true);
    share(1);
    expect(isUp(page)).toBe(false);
    share(0.9);
    expect(isUp(page)).toBe(true);
    vi.unstubAllGlobals();
  });

  it("shows the product in the pinned bar when the merchant asks for it: the photo and price of the size picked", () => {
    const bar = (page: Element) => page.querySelector("[data-bar-product]");
    expect(bar(draw(pdp_add_to_cart, {}))).toBeNull();
    cleanup();
    draw(pdp_variants, SIZES, { layout: "axes" });
    const page = draw(pdp_add_to_cart, SIZES, { bar_shows_product: true });
    expect(bar(page)?.textContent).toContain("دريل دقاق");
    expect(bar(page)?.querySelector("img")?.getAttribute("src")).toBe("https://shop.supabase.co/drill.jpg");
    fireEvent.click(screen.getByRole("button", { name: "أصفر" }));
    fireEvent.click(screen.getByRole("button", { name: "10 ملم" }));
    expect(bar(page)?.textContent).toContain("60,000");
    expect(bar(page)?.querySelector("img")?.getAttribute("src")).toBe("https://shop.supabase.co/10 ملم.jpg");
    fireEvent.click(buttons(/أضف للسلة/)[0]!);
    expect(bar(page)?.querySelector("a")?.textContent).toContain("شوف السلة (1)");
  });
});

describe("the colours shown as photos", () => {
  const colours = (count: number) => {
    const values = Array.from({ length: count }, (_, i) => `لون ${i + 1}`);
    const variants = values.map((value, i) => ({ id: value, name: value, price: 1000, stock_quantity: 5, reserved_quantity: 0, option_values: { اللون: value }, image_url: `https://shop.supabase.co/${i}.jpg` })) as Product["variants"];
    const page = draw(pdp_variants, { options: [{ name: "اللون", option_type: "color", values }], variants }, { layout: "axes", colour_photos: true });
    page.dataset.sectionType = "pdp_variants";
    return page;
  };

  it("stand in even rows, none of them alone in the last one", () => {
    const four = PRODUCT_PAGE_CSS.match(/\{([^{}]+)\{grid-template-columns:repeat\(4,/)?.[1] ?? "";
    for (let count = 2; count <= 12; count += 1) {
      const page = colours(count);
      expect(page.querySelectorAll("[data-axis-photo]")).toHaveLength(count);
      const inRow = page.querySelector(four) ? 4 : 3;
      expect([count, count % inRow === 1]).toEqual([count, false]);
      cleanup();
    }
  });
});

describe("beside the photo on a computer", () => {
  /** The sections a rule of the page's CSS holds for, when they follow each other like this. */
  const held = (rule: string, ...types: string[]) => {
    const at = PRODUCT_PAGE_CSS.indexOf(rule);
    expect(at).toBeGreaterThan(0);
    const page = document.createElement("div");
    page.innerHTML = `<div data-store-root><main>${types.map((type) => `<div><div data-section-type="${type}"><section></section></div></div>`).join("")}</main></div>`;
    document.body.append(page);
    const boxes = [...page.querySelectorAll(PRODUCT_PAGE_CSS.slice(PRODUCT_PAGE_CSS.lastIndexOf("\n", at) + 1, at))].map((box) => box.firstElementChild?.getAttribute("data-section-type"));
    page.remove();
    return boxes;
  };
  const column = (...types: string[]) => held("{grid-column:buy}", ...types);
  const end = (...types: string[]) => held("{grid-row:span 60}", ...types);
  const BUY = ["pdp_info_block", "pdp_variants", "pdp_add_to_cart", "product_facts"];

  it.each(["product_size", "spec_compare"])("keeps the questions in the column, also after %s, which spans the page", (scene) => {
    for (const between of [[], [scene]]) {
      const page = ["pdp_gallery", ...BUY, ...between, "accordion_richtext", "product_grid"];
      expect(column(...page)).toEqual([...BUY, "accordion_richtext"]);
      // What ends the column takes the photo's spare height, and nothing else does.
      expect(end(...page)).toEqual(["accordion_richtext"]);
    }
  });

  it("leaves the questions where a merchant moved them, and ends with what is last then", () => {
    const page = ["pdp_gallery", ...BUY, "product_size", "product_grid", "accordion_richtext"];
    expect(column(...page)).toEqual(BUY);
    expect(end(...page)).toEqual(["product_facts"]);
    expect(end("pdp_gallery", ...BUY, "accordion_richtext", "car_check")).toEqual(["car_check"]);
  });
});
