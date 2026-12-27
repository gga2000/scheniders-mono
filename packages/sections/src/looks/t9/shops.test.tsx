// These looks were drawn around our own photos and full shelves. A shop
// brings what it has: bright photos with a ground of their own, products
// without any, one shelf with a single thing on it, no products at all.

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { AnySectionDefinition, SectionRenderContext } from "../../_types";
import type { Category, Product } from "../../types";
import { t9Looks } from ".";
import productScene from "../t6/product_scene";
import { t9Sections } from "./sections";

const LOCALES = ["ar", "en", "ku"] as const;
const GRIDS = Object.entries(t9Looks.grids ?? {});
const SECTIONS = t9Sections.map((s) => [s.type, s] as [string, AnySectionDefinition]);

const NAMES = ["حمرة مات", "شامبو", "جدر ثقيل", "شمعة", "جنطة إيد", "محفظة"];
const products = NAMES.map((name, i) => ({ id: `p${i}`, slug: `p${i}`, name, price: 10_000 + i, image_url: `https://shop.example.com/${i}.jpg`, stock_quantity: 5, reserved_quantity: 0 }) as unknown as Product);
const bare = { ...products[0], name: "الشمعة الحمراء", image_url: null } as Product;
const shelf = { id: "c1", slug: "lips", name: "شفايف", name_ar: "شفايف", name_en: "Lips", description: "كل الدرجات" } as unknown as Category;

const shop = (locale: string, more: Partial<SectionRenderContext> = {}) =>
  ({
    tenant: { id: "t1", slug: "shop", name: "متجر", contact_phone: "07701234567" },
    products,
    product: products[0],
    categories: [shelf],
    runtime: { locale, now: new Date("2026-12-25T09:00:00Z") },
    ...more,
  }) as unknown as SectionRenderContext;

const draw = (section: AnySectionDefinition, ctx: SectionRenderContext) => {
  const Section = section.render;
  return renderToStaticMarkup(<Section props={section.schema.parse(section.defaultProps)} ctx={ctx} />);
};

const shopPhotos = (html: string) => html.match(/<img[^>]*>/g)?.filter((img) => img.includes("shop.example.com")) ?? [];
const MELTS = /mix-blend|object-contain|opacity-/;

describe("a shop's own photo keeps its true colours", () => {
  it.each(GRIDS)("on the card of %s", (_id, { Card }) => {
    const [photo] = shopPhotos(renderToStaticMarkup(<Card product={products[1]} locale="ar" index={1} priority={false} />));
    expect(photo).toContain("object-cover");
    expect(photo).not.toMatch(MELTS);
  });

  it.each(SECTIONS)("in %s", (_type, section) => {
    for (const photo of shopPhotos(draw(section, shop("ar")))) {
      expect(photo).toContain("object-cover");
      expect(photo).not.toMatch(MELTS);
    }
  });
});

describe("a product without a photo", () => {
  it.each(GRIDS)("shows the letter it is known by on the card of %s", (_id, { Card }) => {
    const html = renderToStaticMarkup(<Card product={bare} locale="ar" index={0} priority={false} />);
    expect(html).toMatch(/data-name-letter[^>]*>\s*<b[^>]*>ش</);
  });

  it("shows it on its own page too, so the name never slides under the bar", () => {
    expect(draw(productScene as unknown as AnySectionDefinition, shop("ar", { product: bare }))).toMatch(/data-name-letter[^>]*>\s*<b[^>]*>ش</);
  });
});

describe("a shop that has just opened", () => {
  it.each(SECTIONS)("%s stands with nothing, one, two and four products, in every language", (_type, section) => {
    for (const n of [0, 1, 2, 4]) for (const locale of LOCALES) expect(draw(section, shop(locale, { products: products.slice(0, n) }))).not.toMatch(/undefined|NaN/);
  });
});

describe("a category's own page", () => {
  it.each(GRIDS)("%s opens on its name, with the way back to all the products", (_id, { CategoryHead }) => {
    if (!CategoryHead) throw new Error("no heading of its own");
    const head = (locale: string, category?: Category) => renderToStaticMarkup(<CategoryHead ctx={shop(locale, { category })} count={2} />);
    expect(head("ar", shelf)).toMatch(/href="[^"]*\/products".*<h1[^>]*>شفايف<\/h1>.*كل الدرجات/);
    expect(head("en", shelf)).toContain(">Lips</h1>");
    expect(head("ar")).toBe("");
  });
});
