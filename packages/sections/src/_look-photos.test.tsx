// =====================================================================
// A shop's own photo in the tech looks (looks/t2)
// =====================================================================
// Our example photos are cut out, so a product stands on the tile's own
// ground. A merchant's photo has a ground of its own: blended or shrunk into
// the same box it turns green, shows the pattern behind it, or floats as a
// pale square. It has to fill its box in its true colours, and stay in it.
// =====================================================================
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { lookGrid } from "./looks";
import { isCutOut } from "./looks/t2/pic";
import type { Product } from "./types";

const EXAMPLE = "/example-products/looks/t2_volt/phone.webp";
const OWN = "https://shop.supabase.co/storage/v1/object/public/products/phone.jpg";
const product = (image_url: string): Product => ({ id: "p1", slug: "p1", name: "موبايل", price: 25000, image_url, stock_quantity: 5 }) as Product;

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
      const card = (url: string) => renderToStaticMarkup(<Card product={product(url)} locale="ar" index={index} priority={false} />).replace(/<style.*?<\/style>/gs, "");
      const photo = (url: string) => card(url).match(/<img[^>]*>/)?.[0] ?? "";
      // Drawn a little larger than whole, and cut by a box of its own: no gap beside it, and nothing over the words.
      expect(photo(OWN)).toMatch(/scale\(calc\(1\/\(1 - var\(--photo-crop,0\.[12]/);
      expect(card(OWN)).toMatch(/overflow-hidden"><img/);
      expect(card(OWN)).not.toContain("mix-blend");
      expect(photo(EXAMPLE)).toContain(id === "t2_nightdesk" ? "object-cover" : "object-contain");
      expect(photo(EXAMPLE)).not.toContain("scale(");
    }
  });
});
