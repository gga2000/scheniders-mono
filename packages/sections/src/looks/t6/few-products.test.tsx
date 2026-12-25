// A new shop has no products, then one, then two. Every part of these looks
// has to stand then as well, and none may speak of products that are not
// there.

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { AnySectionDefinition, SectionRenderContext } from "../../_types";
import type { Product } from "../../types";
import { t6Sections } from "./sections";

const NAMES = ["چاي أخضر", "بايسكل جبلي 26", "خيمة", "منقلة"];
const products = NAMES.map((name, i) => ({ id: `p${i}`, slug: `p${i}`, name, price: 10_000, image_url: `/${i}.jpg`, stock_quantity: 5, reserved_quantity: 0 }) as unknown as Product);

function draw(type: string, n: number, locale = "ar", whatsapp: string | null = "07701234567"): string {
  const section = t6Sections.find((s) => s.type === type) as AnySectionDefinition;
  const Section = section.render;
  const ctx = {
    tenant: { id: "t1", slug: "shop", name: "متجر", contact_phone: whatsapp },
    products: products.slice(0, n),
    product: products[0],
    categories: [],
    runtime: { locale, now: new Date("2026-12-25T09:00:00Z") },
  } as unknown as SectionRenderContext;
  return renderToStaticMarkup(<Section props={section.schema.parse(section.defaultProps)} ctx={ctx} />);
}

describe("a shop that has just opened", () => {
  it.each(t6Sections.map((s) => s.type))("%s stands with nothing, one, two and four products, in every language", (type) => {
    for (const n of [0, 1, 2, 4]) for (const locale of ["ar", "en", "ku"]) expect(draw(type, n, locale)).not.toMatch(/undefined|NaN/);
  });

  it("the packing list waits for two things to pack", () => {
    expect(draw("pack_list", 1)).toBe("");
    expect(draw("pack_list", 2)).toContain(NAMES[1]);
  });

  it("the wheel and the wall leave when they could neither show nor be asked", () => {
    expect(draw("wheel_size", 1, "ar", null)).toBe("");
    expect(draw("wheel_size", 1)).not.toBe("");
    expect(draw("wheel_size", 2, "ar", null)).not.toBe("");
    expect(draw("light_spots", 2, "ar", null)).toBe("");
  });
});
