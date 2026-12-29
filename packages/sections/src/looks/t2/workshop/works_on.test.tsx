// @vitest-environment jsdom
// What a tool works on, between its price and the button.

import { createElement, type ComponentType } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { resolveProductAttributes, type LocaleCode, type ProductAttributeDef } from "@scheniders/shared";
import { StoreBaseProvider } from "../../../helpers/store-context";
import type { SectionRenderContext } from "../../../_types";
import type { Product } from "../../../types";
import product_facts from "../product_facts";
import works_on, { type Props } from "./works_on";

const WORKS: ProductAttributeDef = { id: "d-works", key: "works_on", kind: "text", name_i18n: { ar: "يشتغل على", en: "Works on" }, is_filterable: false, is_comparable: false, display_order: 1, category_ids: null };
const PIECES: ProductAttributeDef = { ...WORKS, id: "d-pieces", key: "pieces", name_i18n: { ar: "القطع" }, display_order: 2 };

function page(line: string | null, { locale = "ar", types = ["works_on", "product_facts"], pieces = "" }: { locale?: LocaleCode; types?: string[]; pieces?: string } = {}): SectionRenderContext {
  const values = [
    ...(line === null ? [] : [{ product_id: "drill", attribute_def_id: WORKS.id, value: { ar: line } }]),
    ...(pieces ? [{ product_id: "drill", attribute_def_id: PIECES.id, value: { ar: pieces } }] : []),
  ];
  return {
    tenant: { id: "t1", slug: "shop", business_name: "عدة" },
    product: { id: "drill", slug: "drill", name: "دريل", price: 50_000, stock_quantity: 5, attributes: resolveProductAttributes([WORKS, PIECES], values) } as unknown as Product,
    products: [],
    categories: [],
    runtime: { page_id: "product", breakpoint: "mobile", locale, audience_segments: [], ab_test_arms: {}, now: new Date("2026-12-28T00:00:00Z"), page_section_types: types },
  } as unknown as SectionRenderContext;
}
const draw = (ctx: SectionRenderContext, over: Partial<Props> = {}) =>
  render(createElement(works_on.render as ComponentType<{ props: Props; ctx: SectionRenderContext }>, { props: works_on.schema.parse({ ...works_on.defaultProps, ...over }), ctx })).container;
/** Each tag: its words and the photo over them. */
const tags = (root: Element) => [...root.querySelectorAll("li")].map((li) => [li.textContent, decodeURIComponent(li.querySelector("img")?.getAttribute("src") ?? "").match(/materials\/(\w+)/)?.[1] ?? null]);

afterEach(cleanup);

describe("what a tool works on", () => {
  it("hangs each material with its photo, in the order the shop wrote them", () => {
    const root = draw(page("طابوق، خشب، حديد"));
    expect(root.querySelector("h2")?.textContent).toBe("يشتغل على");
    expect(tags(root)).toEqual([["طابوق", "brick"], ["خشب", "wood"], ["حديد", "iron"]]);
  });

  it("speaks the shopper's language, and leaves a word it does not know as the shop typed it, without a photo", () => {
    expect(tags(draw(page("خشب، جلد صناعي", { locale: "en" })))).toEqual([["Wood", "wood"], ["جلد صناعي", null]]);
    cleanup();
    expect(tags(draw(page("خشب، جام", { locale: "ku" })))).toEqual([["دار", "wood"], ["شووشە", "glass"]]);
  });

  it("draws nothing for a product without the detail, or with an empty one", () => {
    expect(draw(page(null)).childElementCount).toBe(0);
    cleanup();
    expect(draw(page(" ، ")).childElementCount).toBe(0);
  });

  it("keeps a row to four tags, and shows every material of a glue", () => {
    const columns = (count: number) => {
      cleanup();
      const all = ["خشب", "حديد", "ألمنيوم", "طابوق", "كونكريت", "كاشي", "جص", "مرمر", "بلاستك", "جام", "جلد", "قماش"];
      const root = draw(page(all.slice(0, count).join("، ")));
      expect(tags(root)).toHaveLength(count);
      return Number(root.querySelector("ul")?.style.gridTemplateColumns.match(/repeat\((\d+)/)?.[1]);
    };
    expect([1, 2, 3, 4, 5, 6, 8, 9, 10, 12].map(columns)).toEqual([1, 2, 3, 4, 3, 3, 4, 3, 4, 4]);
  });

  it("goes without a heading the merchant emptied", () => {
    expect(draw(page("خشب"), { heading_i18n: { ar: "" } }).querySelector("h2")).toBeNull();
  });
});

describe("the facts under the button", () => {
  const facts = (ctx: SectionRenderContext) =>
    render(<StoreBaseProvider base="">{createElement(product_facts.render as ComponentType<{ props: unknown; ctx: SectionRenderContext }>, { props: { ...product_facts.defaultProps, style: "tiles" }, ctx })}</StoreBaseProvider>).container.querySelector("dl")?.textContent;

  it("name the materials only on a page where no tags hang", () => {
    expect(facts(page("خشب، حديد", { pieces: "3" }))).toBe("القطع3");
    cleanup();
    expect(facts(page("خشب وحديد", { pieces: "3", types: ["product_facts"], locale: "ku" }))).toContain("دار، ئاسن");
  });
});
