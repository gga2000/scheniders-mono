// @vitest-environment jsdom
// W6.5 — variants on the direct-order form: the choice is shared with the
// picker section, priced and stocked per variant, required at submit.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { StoreBaseProvider } from "./helpers/store-context";
import { parseProductAttributeDefs, resolveProductAttributes } from "@scheniders/shared";
import { useVariantStore } from "./helpers/variant-store";
import { useCart } from "./helpers/cart-store";
import pdp_direct_order from "./pdp_direct_order";
import pdp_variants from "./pdp_variants";
import pdp_add_to_cart from "./pdp_add_to_cart";
import pdp_buy_box from "./pdp_buy_box";
import product_attributes from "./product_attributes";
import type { Product } from "./types";

const runtime = { page_id: "product" as const, breakpoint: "mobile" as const, locale: "ar" as const, audience_segments: [], ab_test_arms: {}, now: new Date("2026-09-10T00:00:00Z") };
const tenant = { id: "77777777-7777-4777-8777-777777777777", business_name: "متجر", store_config: { contact: { whatsapp_number: "07701234567" } } };
const plain: Product = { id: "11111111-1111-4111-8111-111111111111", name: "عطر تجريبي", price: 25000, stock_quantity: 10, reserved_quantity: 0, is_archived: false };
const sized: Product = {
  ...plain,
  variants: [
    { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", product_id: plain.id, name: "50ml", price: 25000, stock_quantity: 5 },
    { id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", product_id: plain.id, name: "100ml", price: 40000, stock_quantity: 0 },
    { id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", product_id: plain.id, name: "200ml", price: 70000, stock_quantity: 2 },
  ],
};

/** Two options: a colour, then a size. */
const shirt: Product = {
  ...plain,
  variants: ["أسود", "أبيض"].flatMap((colour) =>
    ["M", "L"].map((size) => ({
      id: `${colour}-${size}`,
      product_id: plain.id,
      name: `${colour} / ${size}`,
      price: 25000,
      stock_quantity: 3,
      option_values: { اللون: colour, المقاس: size },
    })),
  ),
};

const ctx = (product: Product) => ({ tenant: tenant as never, runtime, products: [], categories: [], product });
const form = (product: Product) =>
  React.createElement(pdp_direct_order.render, { props: pdp_direct_order.defaultProps, ctx: ctx(product) });
const picker = (product: Product) =>
  React.createElement(pdp_variants.render, { props: pdp_variants.defaultProps, ctx: ctx(product) });
const addToCart = (product: Product) =>
  React.createElement(pdp_add_to_cart.render, { props: pdp_add_to_cart.defaultProps, ctx: ctx(product) });
const axes = (product: Product) =>
  React.createElement(pdp_variants.render, { props: { ...pdp_variants.defaultProps, layout: "axes" }, ctx: ctx(product) });
const buyBox = (product: Product) =>
  React.createElement(pdp_buy_box.render, { props: pdp_buy_box.defaultProps, ctx: ctx(product) });
const attributes = (product: Product) =>
  React.createElement(product_attributes.render, { props: product_attributes.defaultProps, ctx: ctx(product) });
const page = (...children: React.ReactElement[]) =>
  React.createElement(StoreBaseProvider, { base: "", children: null }, ...children);
/** The direct-order form's submit button, whatever it is labelled. */
const submitButton = (): HTMLButtonElement => {
  const el = document.querySelector('form button[type="submit"]');
  if (!(el instanceof HTMLButtonElement)) throw new Error("no submit button");
  return el;
};
/** The add-to-cart button on the page (not the pinned copy, which is hidden). */
const cartButton = (): HTMLButtonElement => {
  const el = screen.getAllByRole("button").find((b) => b.textContent?.includes("shopping_bag"));
  if (!(el instanceof HTMLButtonElement)) throw new Error("no add-to-cart button");
  return el;
};
const alerts = () => screen.queryAllByRole("alert").map((a) => a.textContent ?? "");

beforeEach(() => {
  useVariantStore.setState({ selected: {}, pickers: {}, picks: {} });
  useCart.setState({ items: [] });
  window.localStorage.clear();
  vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(new Response("{}"))));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("pdp_direct_order variants (W6.5)", () => {
  it("renders a plain product exactly as before — no option group", () => {
    expect(renderToStaticMarkup(page(form(plain)))).not.toContain('data-layer="variants"');
  });

  it("offers inline options when no picker section is on the page, and demands a choice", () => {
    render(page(form(sized)));
    const group = screen.getByRole("group", { name: "اختار الخيار" });
    const buttons = group.querySelectorAll("button");
    expect(buttons).toHaveLength(3);
    expect((buttons[1] as HTMLButtonElement).disabled).toBe(true); // 100ml sold out
    // Submitting without a choice is refused with a message, not a sold-out state.
    fireEvent.click(submitButton());
    expect(alerts().some((t) => t.includes("اختار الخيار أول"))).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
    fireEvent.click(buttons[2]);
    expect(alerts().some((t) => t.includes("اختار الخيار أول"))).toBe(false);
    expect(useVariantStore.getState().selected[plain.id]).toBe(sized.variants![2].id);
  });

  it("hides the inline options when a pdp_variants section is on the page and follows its choice", () => {
    render(page(picker(sized), form(sized)));
    expect(screen.queryByRole("group", { name: "اختار الخيار" })).toBeNull();
    // Nothing is chosen for the shopper — the picker waits for a tap.
    expect(useVariantStore.getState().selected[plain.id]).toBeUndefined();
    fireEvent.click(screen.getByRole("button", { name: "200ml" }));
    expect(useVariantStore.getState().selected[plain.id]).toBe(sized.variants![2].id);
  });

  it("demands a choice even when the product has a single variant", () => {
    const single: Product = { ...plain, variants: [sized.variants![0]] };
    render(page(form(single)));
    const group = screen.getByRole("group", { name: "اختار الخيار" });
    expect(group.querySelectorAll('[aria-pressed="true"]')).toHaveLength(0);
    fireEvent.click(submitButton());
    expect(fetch).not.toHaveBeenCalled();
  });

  it("with a picker section on the page, an Order tap without a choice says why and goes to the picker", () => {
    render(page(picker(sized), form(sized)));
    // The CTA asks for the choice instead of reading as a working Order button.
    expect(submitButton().textContent).toContain("اختار الخيار");
    expect(submitButton().disabled).toBe(false);
    fireEvent.click(submitButton());
    expect(fetch).not.toHaveBeenCalled();
    expect(alerts().some((t) => t.includes("اختار الخيار أول"))).toBe(true);
    // Focus lands on the picker's first option that can be bought.
    expect(document.activeElement?.textContent).toBe("50ml");
    // Choosing clears the message and the CTA goes back to ordering.
    fireEvent.click(screen.getByRole("button", { name: "200ml" }));
    expect(alerts().some((t) => t.includes("اختار الخيار أول"))).toBe(false);
    expect(submitButton().textContent).not.toContain("اختار الخيار");
  });

  it("with the buy box owning the choice, an Order tap without a choice says why", () => {
    render(page(buyBox(sized), form(sized)));
    fireEvent.click(submitButton());
    expect(fetch).not.toHaveBeenCalled();
    expect(alerts().some((t) => t.includes("اختار الخيار أول"))).toBe(true);
    expect(document.activeElement?.textContent).toContain("50ml");
  });

  it("a picker that hides sold-out options and has none left neither registers nor leaves a dead Order button", () => {
    const allOut: Product = {
      ...sized,
      variants: sized.variants!.map((v) => ({ ...v, stock_quantity: 0 })),
    };
    const hidingPicker = React.createElement(pdp_variants.render, {
      props: { ...pdp_variants.defaultProps, show_oos: false },
      ctx: ctx(allOut),
    });
    render(page(hidingPicker, form(allOut)));
    expect(useVariantStore.getState().pickers[plain.id] ?? 0).toBe(0);
    // Nothing can be bought, so the form says sold out rather than asking.
    expect(submitButton().disabled).toBe(true);
    expect(submitButton().textContent).toContain("نفد المخزون");
  });

  it("states no stock count before a variant is chosen, then the chosen variant's own", () => {
    render(page(picker(sized), form(sized)));
    // 1 was a placeholder before the choice; it must never read as "only 1 left".
    expect(screen.queryByText(/باقي \d+ قطع فقط/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "200ml" }));
    expect(screen.getByText(/باقي 2 بس/)).toBeTruthy();
  });
});

describe("one shared variant choice across the PDP", () => {
  it("add-to-cart asks for the choice, then adds the variant at the variant's price", () => {
    render(page(picker(sized), addToCart(sized)));
    // The picker is on the page, so add-to-cart shows no select of its own.
    expect(screen.queryByLabelText("الخيار")).toBeNull();
    // A tap before the choice adds nothing: it says why and goes to the options.
    fireEvent.click(cartButton());
    expect(useCart.getState().items).toHaveLength(0);
    expect(alerts()).toEqual(["اختار الخيار أول."]);
    expect(document.activeElement?.textContent).toBe("50ml");
    fireEvent.click(screen.getByRole("button", { name: "200ml" }));
    expect(alerts()).toEqual([]);
    fireEvent.click(cartButton());
    const [line] = useCart.getState().items;
    expect(line.variant_id).toBe(sized.variants![2].id);
    expect(line.variant_name).toBe("200ml");
    expect(line.price).toBe(70000);
  });

  it("add-to-cart names the option still owed and goes to its row", () => {
    render(page(axes(shirt), addToCart(shirt)));
    fireEvent.click(cartButton());
    expect(alerts()).toEqual(["اختار اللون أول."]);
    expect(document.activeElement?.textContent).toBe("أسود");
    fireEvent.click(screen.getByRole("button", { name: "أسود" }));
    fireEvent.click(cartButton());
    expect(alerts()).toEqual(["اختار المقاس أول."]);
    expect(document.activeElement?.textContent).toBe("M");
    expect(useCart.getState().items).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "L" }));
    fireEvent.click(cartButton());
    expect(useCart.getState().items.map((line) => line.variant_name)).toEqual(["أسود / L"]);
  });

  it("add-to-cart stays shut for a product with nothing left to choose", () => {
    const gone: Product = { ...sized, variants: sized.variants!.map((v) => ({ ...v, stock_quantity: 0 })) };
    render(page(picker(gone), addToCart(gone)));
    expect(cartButton().disabled).toBe(true);
    expect(cartButton().textContent).toContain("نفد المخزون");
  });

  it("add-to-cart without a picker asks with its own list", () => {
    render(page(addToCart(sized)));
    fireEvent.click(cartButton());
    expect(useCart.getState().items).toHaveLength(0);
    expect(alerts()).toEqual(["اختار الخيار أول."]);
    expect(document.activeElement).toBe(screen.getByLabelText("الخيار"));
  });

  it("add-to-cart without a picker writes its own select into the shared store", () => {
    render(page(addToCart(sized), form(sized)));
    fireEvent.change(screen.getByLabelText("الخيار"), { target: { value: sized.variants![0].id } });
    expect(useVariantStore.getState().selected[plain.id]).toBe(sized.variants![0].id);
    // The direct-order form on the same page now sells that variant.
    const group = screen.getByRole("group", { name: "اختار الخيار" });
    expect(group.querySelector('[aria-pressed="true"]')?.textContent).toContain("50ml");
  });

  it("the buy box pre-selects nothing and shares its pick", () => {
    render(page(buyBox(sized), form(sized)));
    expect(useVariantStore.getState().selected[plain.id]).toBeUndefined();
    // The buy box registers as the picker, so the form shows no second one.
    expect(screen.queryByRole("group", { name: "اختار الخيار" })).toBeNull();
    // The order form's own button says the same words but stays live, so it is left out.
    const ctas = screen.getAllByRole("button", { name: /اختار الخيار/ }).filter((b) => !b.closest("form"));
    expect(ctas.length).toBeGreaterThan(0);
    expect(ctas.every((b) => (b as HTMLButtonElement).disabled)).toBe(true);
    fireEvent.click(screen.getAllByRole("button", { name: /50ml/ })[0]);
    expect(useVariantStore.getState().selected[plain.id]).toBe(sized.variants![0].id);
  });

  it("asks for a pick beside each row until there is one", () => {
    render(page(axes(shirt)));
    const asked = () => [...document.querySelectorAll("[data-variant-axes] [role=group]")].map((g) => g.querySelector("[data-ask]")?.getAttribute("data-ask") ?? null);
    expect(asked()).toEqual(["اختار", "اختار"]);
    fireEvent.click(screen.getByRole("button", { name: "أسود" }));
    expect(asked()).toEqual([null, "اختار"]);
    cleanup();
    // Nothing is left to choose from.
    render(page(axes({ ...shirt, variants: shirt.variants?.map((v) => ({ ...v, stock_quantity: 0 })) })));
    expect(asked()).toEqual([null, null]);
  });

  it("shows the colours' own photos where the shop asks for them, and dots where they have none of their own", () => {
    const photos = (image: (colour: string) => string | null, props = {}) => {
      cleanup();
      const product = { ...shirt, variants: shirt.variants?.map((v) => ({ ...v, image_url: image(v.option_values?.["اللون"] ?? "") })) };
      render(page(React.createElement(pdp_variants.render, { props: { ...pdp_variants.defaultProps, layout: "axes", ...props }, ctx: ctx(product) })));
      return [...document.querySelectorAll("[data-axis-photo] img")].map((img) => img.getAttribute("src"));
    };
    const own = (colour: string) => `https://cdn.example.com/${colour === "أسود" ? "black" : "white"}.jpg`;
    const on = { colour_photos: true };
    expect(photos(own, on)).toEqual([own("أسود"), own("أبيض")]);
    expect(photos(own)).toEqual([]);
    expect(photos(() => own("أسود"), on)).toEqual([]);
    expect(photos(() => null, on)).toEqual([]);
    // A tile is still named by its colour alone.
    photos(own, on);
    expect(screen.getByRole("button", { name: "أبيض" }).textContent).toBe("أبيض");
  });

  it("attributes still render beside a product sold by variant", () => {
    const defs = parseProductAttributeDefs([
      {
        id: "d1", key: "scent_family", kind: "enum", display_order: 0,
        name_i18n: { ar: "العائلة العطرية", en: "Scent family" },
        options: [{ value: "oriental", label_i18n: { ar: "شرقي", en: "Oriental" } }],
      },
    ]);
    const withAttrs: Product = {
      ...sized,
      attributes: resolveProductAttributes(defs, [
        { product_id: plain.id, attribute_def_id: "d1", value: "oriental" },
      ]),
    };
    render(page(attributes(withAttrs), picker(withAttrs), form(withAttrs)));
    expect(screen.getByText("العائلة العطرية")).toBeTruthy();
    expect(screen.getByText("شرقي")).toBeTruthy();
    expect(useVariantStore.getState().selected[plain.id]).toBeUndefined();
  });
});
