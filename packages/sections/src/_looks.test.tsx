// The looks (looks/): a `look_id` hands the header, the footer and the
// product grid to a store template's own drawing. A store must never lose
// one of them because its look is unknown to this deploy.

import type { ReactElement } from "react";
import { describe, expect, it } from "vitest";
import type { SectionRenderContext } from "./_types";
import { getSection } from "./index";
import { headerOverHero, lookFooter, lookGrid, lookHeader, PACKS } from "./looks";
import type { Category } from "./types";

describe("looks", () => {
  it("an unknown look, or none, leaves the section to draw itself", () => {
    for (const find of [lookGrid, lookHeader, lookFooter]) {
      expect(find(undefined)).toBeNull();
      expect(find("no_such_look")).toBeNull();
      expect(find("toString")).toBeNull();
    }
  });

  it("knows whose header lies over the first block of the home page", () => {
    expect(headerOverHero({ look_id: "t3_dawn" })).toBe(true);
    expect(headerOverHero({ look_id: "t2_volt" })).toBe(false);
    expect(headerOverHero({ layout: "floating_pill", surface: "overlay" })).toBe(true);
    expect(headerOverHero({ layout: "floating_pill" })).toBe(false);
    expect(headerOverHero(undefined)).toBe(false);
    for (const id of PACKS.flatMap((pack) => pack.headerOverHero ?? [])) expect(lookHeader(id), id).not.toBeNull();
  });

  it("the three sections keep a look id, and a broken one never drops the section", () => {
    for (const type of ["site_header", "site_footer", "product_grid"]) {
      const def = getSection(type)!;
      const base = def.defaultProps as Record<string, unknown>;
      expect(def.schema.parse({ ...base, look_id: "t1_x" }), type).toMatchObject({ look_id: "t1_x" });
      const broken = def.schema.safeParse({ ...base, look_id: 7 });
      expect(broken.success, type).toBe(true);
      expect((broken.data as Record<string, unknown>).look_id, type).toBeUndefined();
    }
  });

  it("a look's menu lists the same categories on every page of the store", () => {
    const header = getSection("site_header")!;
    const category: Category = { id: "c1", name: "موبايلات", slug: "phones", image_url: null };
    // A product's page: it loaded its own products, none of this category's.
    const ctx = {
      tenant: { id: "t", slug: "s", business_name: "متجر" },
      products: [],
      categories: [category],
      category_covers: { c1: { count: 3, image: "/phone.webp" } },
      runtime: { locale: "ar", page_id: "product" },
    } as unknown as SectionRenderContext;
    const drawn = header.render({ props: header.schema.parse({ ...(header.defaultProps as object), look_id: "t2_volt" }), ctx }) as ReactElement<{ categories: unknown[] }>;
    expect(drawn.props.categories).toEqual([expect.objectContaining({ id: "c1", count: 3, image: "/phone.webp" })]);
  });
});
