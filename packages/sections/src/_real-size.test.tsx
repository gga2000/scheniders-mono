// @vitest-environment jsdom
// =====================================================================
// A product's real size (looks/t2)
// =====================================================================
// The merchant types how wide, deep and tall a piece is, on the product or
// on one of its sizes. The facts say it, and the appliance shop draws it:
// on the product's own page, in the kitchen, and in the space the shopper
// sets. A shop's own photo is shown whole, whatever its shape.
// =====================================================================

import { createElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import { StoreBaseProvider } from "./helpers/store-context";
import { useVariantStore } from "./helpers/variant-store";
import { freeEdges, isPlain, meltMask } from "./helpers/whole-photo";
import { fixtureTenant } from "./_pdp-fixtures";
import counter_shelf from "./looks/t2/enamel/counter_shelf";
import fit_finder from "./looks/t2/enamel/fit_finder";
import product_size from "./looks/t2/enamel/product_size";
import product_facts from "./looks/t2/product_facts";
import type { Product } from "./types";

type Size = { width_cm: number; depth_cm: number | null; height_cm: number | null };
const cm = (width_cm: number, height_cm: number | null, depth_cm: number | null = null): Size => ({ width_cm, height_cm, depth_cm });

function appliance(id: string, over: Partial<Product> = {}): Product {
  return {
    id,
    slug: id,
    name: id,
    price: 250000,
    stock_quantity: 9,
    reserved_quantity: 0,
    is_archived: false,
    image_url: `https://shop.supabase.co/storage/v1/object/public/${id}.jpg`,
    ...over,
  } as Product;
}

const sizes = (...values: [string, Size | null][]): Partial<Product> => ({
  options: [{ name: "الحجم", option_type: "size", values: values.map(([l]) => l), values_metadata: values.map(([label, size]) => ({ label, ...(size ? { size } : {}) })) }],
});

function draw<P>(def: SectionDefinition<P>, over: Partial<SectionRenderContext>, page?: string[], props: Partial<P> = {}) {
  const ctx = {
    tenant: fixtureTenant,
    products: [],
    categories: [],
    ...over,
    runtime: { page_id: "product", breakpoint: "mobile", locale: "ar", audience_segments: [], ab_test_arms: {}, now: new Date("2026-12-25T00:00:00Z"), page_section_types: page },
  } as unknown as SectionRenderContext;
  return render(<StoreBaseProvider base="">{createElement(def.render, { props: { ...def.defaultProps, ...props }, ctx })}</StoreBaseProvider>).container;
}

const drawn = (page: Element) => page.querySelector("[data-piece-size]")?.getAttribute("data-piece-size");

afterEach(() => {
  cleanup();
  act(() => useVariantStore.setState({ picks: {}, preview: {} }));
});

describe("the facts", () => {
  const fridge = appliance("fridge", { dimensions: cm(60, 180, 68) });

  it("say every side by its name", () => {
    const facts = draw(product_facts, { product: fridge }).querySelector("dl")!;
    expect(facts.querySelector("dt")?.textContent).toBe("الأبعاد");
    expect(facts.querySelector("dd")?.textContent).toBe("عرض 60 × عمق 68 × ارتفاع 180 سم");
  });

  it("lead to a drawing of the size on the same page, unless it cannot be drawn", () => {
    const facts = draw(product_facts, { product: fridge }, ["product_size"]);
    expect(facts.querySelector(`a[href="#${product_size.anchor}"]`)?.textContent).toBe("يدخل بمكانك؟عرض 60 × عمق 68 × ارتفاع 180 سم");
    // Said once: not in the list too.
    expect(facts.querySelector("dl")).toBeNull();
    cleanup();
    // No height, no drawing: the numbers are said.
    const flat = draw(product_facts, { product: { ...fridge, dimensions: cm(60, null) } }, ["product_size"]);
    expect(flat.querySelector("a")).toBeNull();
    expect(flat.querySelector("dl")?.textContent).toContain("عرض 60 سم");
  });

  it("lead nowhere when the drawing is not on the page, or the merchant turned the lines off", () => {
    expect(draw(product_facts, { product: fridge }).querySelector("a")).toBeNull();
    cleanup();
    expect(draw(product_facts, { product: fridge }, ["product_size"], { show_shortcuts: false }).innerHTML).toBe("");
  });
});

describe("the product at its real size", () => {
  it("follows the size the shopper picks, and names it", () => {
    const washer = appliance("washer", { dimensions: cm(60, 85, 60), ...sizes(["7 كيلو", null], ["12 كيلو", cm(68, 98, 70)]) });
    const page = draw(product_size, { product: washer });
    expect(drawn(page)).toBe("60x85");
    act(() => useVariantStore.getState().setPicks("washer", { الحجم: "12 كيلو" }));
    expect(drawn(page)).toBe("68x98");
    expect(page.textContent).toContain("مرسومة بحجم 12 كيلو");
    expect(page.textContent).toContain("العمق 70 سم");
    // A size with no numbers of its own is drawn at the product's.
    act(() => useVariantStore.getState().setPicks("washer", { الحجم: "7 كيلو" }));
    expect(drawn(page)).toBe("60x85");
  });

  it("draws a product sized only on its options, and nothing without a height", () => {
    expect(drawn(draw(product_size, { product: appliance("tv", sizes(["55 إنج", cm(123, 71)])) }))).toBe("123x71");
    cleanup();
    expect(draw(product_size, { product: appliance("tv", { dimensions: cm(123, null) }) }).innerHTML).toBe("");
  });
});

describe("the kitchen", () => {
  const kettle = appliance("kettle", { dimensions: cm(20, 25) });
  const fridge = appliance("fridge", sizes(["18 قدم", cm(70, 178)]));
  const oven = appliance("oven", { dimensions: cm(60, 85) });
  const mixer = appliance("mixer");

  it("stands every piece at its own size, from its options too", () => {
    const page = draw(counter_shelf, { products: [kettle, fridge, mixer, oven] });
    const box = (id: string) => page.querySelector<HTMLElement>(`a[href="/products/${id}"] .en-panel`);
    expect(box("fridge")?.style.height).toBe("calc(var(--cm) * 178)");
    expect(box("kettle")?.style.width).toBe("calc(var(--cm) * 20)");
    // A piece without a size could only stand there at a size we made up.
    expect(page.querySelector('a[href="/products/mixer"]')).toBeNull();
  });

  it("stays away until three products have a size", () => {
    expect(draw(counter_shelf, { products: [kettle, fridge, mixer] }).innerHTML).toBe("");
  });

  it("offers what fits the space the shopper sets", () => {
    draw(fit_finder, { products: [kettle, fridge, oven] });
    expect(screen.getByRole("button", { name: "fridge" })).toBeTruthy();
    fireEvent.change(screen.getByRole("slider"), { target: { value: "65" } });
    expect(screen.queryByRole("button", { name: "fridge" })).toBeNull();
    expect(screen.getByRole("button", { name: "oven" }).getAttribute("aria-pressed")).toBe("true");
  });
});

describe("a shop's own photo", () => {
  it("covers a box of its own shape, and shows whole in any other", () => {
    expect(freeEdges(1, 1)).toBeNull();
    expect(freeEdges(1, 1.04)).toBeNull();
    expect(freeEdges(0.75, 1)).toMatchObject({ axis: "x", bar: 0.125, zoom: 1 });
    // How much may be cut is the caller's to say: enough of it, and the photo covers the box;
    // not enough, and the photo stands that much larger in it.
    expect(freeEdges(0.75, 1, 0.3)).toBeNull();
    expect(freeEdges(0.5, 1, 0.2)).toMatchObject({ axis: "x", bar: 0.1875, zoom: 1.25 });
    // Not measured yet.
    expect(freeEdges(Number.NaN, 1)).toBeNull();
  });

  it("melts at its two free edges, where its own ground carries on", () => {
    // A square photo in a box three times as tall: a third of it, in the middle, comes up over a tenth of its own height.
    expect(meltMask(freeEdges(1, 1 / 3)!)).toBe(
      "linear-gradient(to bottom,rgb(0 0 0/0) 33.3%,rgb(0 0 0/0.16) 34.2%,rgb(0 0 0/0.5) 35%,rgb(0 0 0/0.84) 35.8%,rgb(0 0 0/1) 36.7%,rgb(0 0 0/1) 63.3%,rgb(0 0 0/0.84) 64.2%,rgb(0 0 0/0.5) 65%,rgb(0 0 0/0.16) 65.8%,rgb(0 0 0/0) 66.7%)",
    );
    // A tall photo in a wide box melts at its sides.
    expect(meltMask(freeEdges(0.5, 1)!)).toMatch(/^linear-gradient\(to right,rgb\(0 0 0\/0\) 25%/);
    // The mask grows with a photo that stands larger, so it melts at the same place on the photo.
    expect(meltMask(freeEdges(0.5, 1, 0.2)!)).toBe(meltMask(freeEdges(0.5, 1)!));
  });

  it("is never cut when it was taken on a plain ground, whose colour carries on unseen", () => {
    const ground = (...shades: number[]) => shades.flatMap((v) => [v, v, v, 255]);
    const wall = Array.from({ length: 64 }, (_, i) => 238 - Math.round(i / 2));
    // White, a studio's fall of light, a photo already cut out, a cable that runs off the photo.
    expect(isPlain(ground(...Array<number>(64).fill(255)))).toBe(true);
    expect(isPlain(ground(...wall))).toBe(true);
    expect(isPlain(Array<number>(256).fill(0))).toBe(true);
    expect(isPlain(ground(20, 20, 20, ...Array<number>(61).fill(250)))).toBe(true);
    // A table in front of a wall, a full shop.
    expect(isPlain(ground(...Array<number>(32).fill(230), ...Array<number>(32).fill(120)))).toBe(false);
    expect(isPlain(ground(...Array.from({ length: 64 }, (_, i) => (i % 3) * 90)))).toBe(false);
  });
});
