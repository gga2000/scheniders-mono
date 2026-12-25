// These looks were drawn around photos we shot, some of which melt into the
// page. A shop brings its own: bright, square, with a ground of its own.
// Wherever such a photo stands it fills its frame in its true colours.

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { AnySectionDefinition, SectionRenderContext } from "../../_types";
import type { Product } from "../../types";
import { t6Looks } from ".";
import { t6Sections } from "./sections";

const OWN = "https://shop.example.com/products/photo.jpg";
const product = (name: string, i: number) =>
  ({ id: `p${i}`, slug: `p${i}`, name, price: 10_000 + i, image_url: `${OWN}?${i}`, stock_quantity: 5, reserved_quantity: 0 }) as unknown as Product;

/** One shop with something for each of the five. */
const NAMES = ["چاي أخضر", "بابونج", "جنطة كروشيه", "ياسمين بسندانة", "بايسكل جبلي 26", "خيمة لأربع أشخاص", "منقلة شوي", "كتلي چاي"];
const ctx = {
  tenant: { id: "t1", slug: "shop", name: "متجر", contact_phone: "07701234567" },
  products: NAMES.map(product),
  product: product("خيمة لأربع أشخاص", 5),
  categories: [],
  runtime: { locale: "ar", now: new Date("2026-12-25T09:00:00Z") },
} as unknown as SectionRenderContext;

const shopPhotos = (html: string) => html.match(/<img[^>]*>/g)?.filter((img) => img.includes("shop.example.com")) ?? [];
const MELTS = /mix-blend|object-contain|opacity-/;

describe("a shop's own photo", () => {
  it.each(Object.entries(t6Looks.grids ?? {}))("%s: fills its card in its true colours", (_id, { Card }) => {
    for (const index of [0, 1, 4]) {
      const [photo] = shopPhotos(renderToStaticMarkup(<Card product={product("جنطة", index)} locale="ar" index={index} priority={false} />));
      expect(photo).toContain("object-cover");
      expect(photo).not.toMatch(MELTS);
    }
  });

  it.each(t6Sections.map((s) => [s.type, s] as [string, AnySectionDefinition]))("%s: the same", (_type, section) => {
    const Section = section.render;
    for (const photo of shopPhotos(renderToStaticMarkup(<Section props={section.schema.parse(section.defaultProps)} ctx={ctx} />))) {
      expect(photo).toContain("object-cover");
      expect(photo).not.toMatch(MELTS);
    }
  });
});

describe("the buy button on a short phone", () => {
  // The page's own CSS starts the shared buy box at its button, so the pinned
  // bar shows until there is a button on the screen. It finds the box by the
  // bar that stands right after it.
  it("has its pinned bar right after the box that holds it", () => {
    const scene = t6Sections.find((s) => s.type === "product_scene");
    if (!scene) throw new Error("no product_scene in t6");
    const Section = scene.render;
    const html = renderToStaticMarkup(<Section props={scene.schema.parse(scene.defaultProps)} ctx={ctx} />);
    expect(html).toMatch(/<\/section><div[^>]* class="fixed /);
  });
});
