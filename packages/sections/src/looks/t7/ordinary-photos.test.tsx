// These looks were drawn around photos we shot, some of which are cut out.
// A shop brings its own: bright, square, with a ground of its own. Wherever
// such a photo stands it fills its frame in its true colours.

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { AnySectionDefinition, SectionRenderContext } from "../../_types";
import type { Product } from "../../types";
import { t7Looks } from ".";
import { t7Sections } from "./sections";

const OWN = "https://shop.example.com/products/photo.jpg";
const SIZES = ["L", "3-4"];
const product = (name: string, i: number) =>
  ({
    id: `p${i}`,
    slug: `p${i}`,
    name,
    price: 10_000 + i * 4_000,
    image_url: `${OWN}?${i}`,
    stock_quantity: 5,
    reserved_quantity: 0,
    options: [{ name: "المقاس", option_type: "size", values: SIZES }],
    variant_summary: SIZES.map((size) => ({ option_values: { المقاس: size }, available: 2, image_url: null })),
  }) as unknown as Product;

/** One shop with something for each of the five. */
const NAMES = ["شال شيفون", "شال حرير", "نفنوف كتان", "قميص", "قمصلة جلد", "طقم أطفال", "بنطرون جينز", "هودي"];
const ctx = {
  tenant: { id: "t1", slug: "shop", name: "متجر", contact_phone: "07701234567" },
  products: NAMES.map(product),
  categories: [],
  runtime: { locale: "ar", now: new Date("2026-12-25T09:00:00Z") },
} as unknown as SectionRenderContext;

const shopPhotos = (html: string) => html.match(/<img[^>]*>/g)?.filter((img) => img.includes("shop.example.com")) ?? [];
const MELTS = /mix-blend|object-contain|opacity-/;

describe("a shop's own photo", () => {
  it.each(Object.entries(t7Looks.grids ?? {}))("%s: fills its card in its true colours", (_id, { Card }) => {
    for (const index of [0, 1, 4]) {
      const [photo] = shopPhotos(renderToStaticMarkup(<Card product={product("جنطة", index)} locale="ar" index={index} priority={false} />));
      expect(photo).toContain("object-cover");
      expect(photo).not.toMatch(MELTS);
    }
  });

  it.each(t7Sections.map((s) => [s.type, s] as [string, AnySectionDefinition]))("%s: the same", (_type, section) => {
    const Section = section.render;
    for (const photo of shopPhotos(renderToStaticMarkup(<Section props={section.schema.parse(section.defaultProps)} ctx={ctx} />))) {
      expect(photo).toContain("object-cover");
      expect(photo).not.toMatch(MELTS);
    }
  });
});
