// The looks were drawn around photos we shot. A shop brings its own: bright,
// square, in any order. These are the two places where that once broke them.

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { SectionRenderContext } from "../../_types";
import type { Product } from "../../types";
import routineSwitch, { resolveRoutines } from "./dawn/routine_switch";
import galleryHalls from "./gallery/gallery_halls";

const product = (name: string, image_url = "/p.webp") =>
  ({ id: name, slug: name, name, price: 10_000, image_url, stock_quantity: 5, reserved_quantity: 0 }) as unknown as Product;

const ctx = (...products: Product[]) =>
  ({ tenant: { id: "t1", slug: "shop", name: "متجر" }, products, categories: [], runtime: { locale: "ar" } }) as unknown as SectionRenderContext;

const routines = (...names: string[]) => {
  const { morning, evening } = resolveRoutines(routineSwitch.defaultProps, ctx(...names.map((n) => product(n))));
  return { morning, evening, names: (r: typeof morning) => r.steps.map((s) => s.name) };
};

describe("the beauty routine", () => {
  it("finds its steps by name and puts them in the order of a routine", () => {
    const r = routines("أحمر شفاه", "كريم واقي شمس", "زيت شعر", "سيروم", "كريم ليلي", "غسول");
    expect(r.names(r.morning)).toEqual(["غسول", "سيروم", "كريم واقي شمس"]);
    expect(r.names(r.evening)).toEqual(["غسول", "سيروم", "كريم ليلي"]);
    expect(r.morning.ordered && r.evening.ordered).toBe(true);
  });

  it("does not call other products a routine", () => {
    const r = routines("أحمر شفاه", "حمرة", "ماسكارا", "غسول", "فرشة");
    expect(r.morning.ordered).toBe(false);
    expect(r.names(r.morning)).toEqual(["أحمر شفاه", "حمرة", "ماسكارا", "غسول"]);
  });
});

describe("the perfume halls", () => {
  const draw = (image: string, halls: { product_id: string; image_url?: string }[] = []) =>
    renderToStaticMarkup(galleryHalls.render({ props: { halls }, ctx: ctx(product("عود", image)) } as never));

  it("stands an ordinary photo in an arch, off the wall the name is written on", () => {
    expect(draw("https://cdn.example.com/a.jpg")).toContain("rounded-t-full");
  });

  it("lets a photo made for the hall fill it", () => {
    expect(draw("/example-products/looks/t3_gallery/wine.webp")).not.toContain("rounded-t-full");
    expect(draw("/a.jpg", [{ product_id: "عود", image_url: "/hall.webp" }])).not.toContain("rounded-t-full");
  });
});
