// The looks (looks/): a `look_id` hands the header, the footer and the
// product grid to a store template's own drawing, and dresses the pages an
// order goes through. A store must never lose one of them because its look
// is unknown to this deploy.

import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { SectionRenderContext } from "./_types";
import { getSection } from "./index";
import { headerOverHero, lookFooter, lookGrid, lookHeader, lookOrders, PACKS } from "./looks";
import type { Category } from "./types";

/** Each look whose header lies over an opening, with that opening. */
const OVER = PACKS.flatMap((pack) => Object.entries(pack.headerOverHero ?? {}).flatMap(([id, openings]) => [openings].flat().map((opening): [string, string] => [id, opening])));

function drawHeader(look_id: string, page_id: string, page_section_types: string[]): string {
  const header = getSection("site_header")!;
  const ctx = { tenant: { id: "t", slug: "s", business_name: "متجر" }, products: [], categories: [], runtime: { locale: "ar", page_id, page_section_types } } as unknown as SectionRenderContext;
  return renderToStaticMarkup(header.render({ props: header.schema.parse({ ...(header.defaultProps as object), look_id }), ctx }) as ReactElement);
}

describe("looks", () => {
  it("an unknown look, or none, leaves the section to draw itself", () => {
    for (const find of [lookGrid, lookHeader, lookFooter, lookOrders]) {
      expect(find(undefined)).toBeNull();
      expect(find("no_such_look")).toBeNull();
      expect(find("toString")).toBeNull();
    }
  });

  it("knows whose header lies over the first block of the home page", () => {
    expect(headerOverHero({ look_id: "t3_dawn" }, ["routine_switch", "product_grid"])).toBe(true);
    expect(headerOverHero({ look_id: "t2_volt" }, ["device_stage"])).toBe(false);
    expect(headerOverHero({ layout: "floating_pill", surface: "overlay" }, ["hero_image"])).toBe(true);
    expect(headerOverHero({ layout: "floating_pill" }, ["hero_image"])).toBe(false);
    expect(headerOverHero(undefined, [])).toBe(false);
  });

  it("a look's header lies only on the look's own opening, and only where that stands first", () => {
    for (const [id, opening] of OVER) {
      expect(lookHeader(id), id).not.toBeNull();
      expect(getSection(opening)?.valid_on, id).toContain("home");
      expect(headerOverHero({ look_id: id }, [opening, "product_grid"]), id).toBe(true);
      expect(headerOverHero({ look_id: id }, ["product_grid", opening]), id).toBe(false);
      expect(headerOverHero({ look_id: id }, []), id).toBe(false);
    }
  });

  // A bar with no ground of its own (`absolute`, or kashta's empty box) must
  // be one the store knows of: it puts a returning customer's card under the
  // opening instead of under the bar.
  it.each(PACKS.flatMap((pack) => Object.keys(pack.headers ?? {})))("%s: the bar stands on its own line unless the look's opening is first", (id) => {
    const opening = new Map(OVER).get(id);
    const floats = (page_id: string, shown: string[]) => /<header[^>]*class="[^"]*(?<![\w-])(absolute|h-0)(?![\w-])/.test(drawHeader(id, page_id, shown));
    expect(floats("home", ["product_grid", ...(opening ? [opening] : [])])).toBe(false);
    expect(floats("cart", opening ? [opening] : [])).toBe(false);
    if (/^t[679]_/.test(id)) expect(floats("home", [opening ?? "", "product_grid"])).toBe(true);
  });

  it("mist's bar, which asks the page what it lies on, is told when the opening is not first", () => {
    expect(drawHeader("t3_mist", "home", ["product_grid", "perfume_bottle"])).toContain("<header data-mist-bar=\"rtl\" data-own-line=");
    expect(drawHeader("t3_mist", "home", ["perfume_bottle", "product_grid"])).not.toContain("data-own-line=");
    expect(drawHeader("t3_mist", "product", ["product_stage"])).not.toContain("data-own-line=");
  });

  it("the sections keep a look id, and a broken one never drops the section", () => {
    const orders = ["cart_line_items", "cart_summary", "checkout_form", "checkout_order_summary", "order_confirmation"];
    for (const type of ["site_header", "site_footer", "product_grid", ...orders]) {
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
