// =====================================================================
// A shop's own photo in the tech looks (looks/t2)
// =====================================================================
// Our example photos are cut out, so the looks melt their white ground
// into the page. A merchant's photo has a ground of its own: blended or
// shrunk into the same box it turns green, shows the pattern behind it, or
// floats as a pale square. It has to fill its box in its true colours.
// =====================================================================
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { lookGrid } from "./looks";
import { isCutOut } from "./looks/t2/pic";
import type { Product } from "./types";

const EXAMPLE = "/example-products/looks/t2_volt/phone.webp";
const OWN = "https://shop.supabase.co/storage/v1/object/public/products/phone.jpg";
const product = (image_url: string): Product => ({ id: "p1", slug: "p1", name: "موبايل", price: 25000, image_url, stock_quantity: 5 }) as Product;
const MELTS = /mix-blend-multiply|object-contain|t2-lift\)/;

describe("photos in the tech looks", () => {
  it("knows our cut-out examples from a shop's own photo", () => {
    expect(isCutOut(EXAMPLE)).toBe(true);
    expect(isCutOut(OWN)).toBe(false);
    expect(isCutOut("/example-products/electronics-1-main.webp")).toBe(false);
    expect(isCutOut(null)).toBe(false);
  });

  it.each(["t2_volt", "t2_nightdesk", "t2_enamel", "t2_livery", "t2_workshop"])("%s: a shop's own photo fills its card", (id) => {
    const Card = lookGrid(id)!.Card;
    for (const index of [0, 1, 5]) {
      const photo = (url: string) => renderToStaticMarkup(<Card product={product(url)} locale="ar" index={index} priority={false} />).match(/<img[^>]*>/)?.[0] ?? "";
      expect(photo(OWN)).toContain("object-cover");
      expect(photo(OWN)).not.toMatch(MELTS);
      if (id !== "t2_nightdesk") expect(photo(EXAMPLE)).toMatch(MELTS);
    }
  });
});
