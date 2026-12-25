// These looks were drawn around photos we shot, some of which are lit in the
// shop's own colour. A shop brings its own: bright, square, with a ground of
// its own. Wherever such a photo stands it fills its frame in its true
// colours.

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { AnySectionDefinition, SectionRenderContext } from "../../_types";
import type { Product } from "../../types";
import { t8Looks } from ".";
import { t8Sections } from "./sections";

const OWN = "https://shop.example.com/products/photo.jpg";
const product = (name: string, i: number) =>
  ({ id: `p${i}`, slug: `p${i}`, name, price: 10_000 + i, image_url: `${OWN}?${i}`, stock_quantity: 5, reserved_quantity: 0 }) as unknown as Product;

/** One shop with something for each of the five. */
const NAMES = ["كفر iPhone 15 Pro", "كفر Galaxy S25 Ultra", "لابتوب للدراسة", "لابتوب ألعاب RTX", "سماعة راس عازلة", "سبيكر حفلات", "باور بانك 20000", "محطة طاقة 500"];
const ctx = {
  tenant: { id: "t1", slug: "shop", name: "متجر", contact_phone: "07701234567" },
  products: NAMES.map(product),
  product: product("سماعة راس عازلة", 4),
  categories: [],
  runtime: { locale: "ar", now: new Date("2026-12-25T09:00:00Z") },
} as unknown as SectionRenderContext;

const shopPhotos = (html: string) => html.match(/<img[^>]*>/g)?.filter((img) => img.includes("shop.example.com")) ?? [];
const MELTS = /mix-blend|object-contain|opacity-/;

describe("a shop's own photo", () => {
  it.each(Object.entries(t8Looks.grids ?? {}))("%s: fills its card in its true colours", (_id, { Card }) => {
    for (const index of [0, 1, 4]) {
      const [photo] = shopPhotos(renderToStaticMarkup(<Card product={product("كفر", index)} locale="ar" index={index} priority={false} />));
      expect(photo).toContain("object-cover");
      expect(photo).not.toMatch(MELTS);
    }
  });

  it.each(t8Sections.map((s) => [s.type, s] as [string, AnySectionDefinition]))("%s: the same", (_type, section) => {
    const Section = section.render;
    for (const photo of shopPhotos(renderToStaticMarkup(<Section props={section.schema.parse(section.defaultProps)} ctx={ctx} />))) {
      expect(photo).toContain("object-cover");
      expect(photo).not.toMatch(MELTS);
    }
  });
});

describe("the product in its frame", () => {
  const section = t8Sections.find((s) => s.type === "product_set") as AnySectionDefinition;
  const Section = section.render;
  const draw = (frame: string) => renderToStaticMarkup(<Section props={section.schema.parse({ ...(section.defaultProps as object), frame })} ctx={ctx} />);

  it.each(["case", "window", "player", "battery", "slot"])("%s: shows the photo, the name and one buy box", (frame) => {
    const html = draw(frame);
    expect(shopPhotos(html)[0]).toContain("object-cover");
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain("سماعة راس عازلة");
  });

  // The page's own CSS starts the shared buy box at its button, so the pinned
  // bar shows until there is a button on the screen. It finds the box by the
  // bar that stands right after it.
  it("has its pinned bar right after the box that holds the button", () => {
    expect(draw("case")).toMatch(/<\/section><div[^>]* class="fixed /);
  });
});
