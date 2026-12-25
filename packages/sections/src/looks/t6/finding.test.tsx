// @vitest-environment jsdom
//
// A store puts two rows of its own between the opening and what follows it:
// what its ads show, and what this phone opened lately. Most shoppers have
// nothing in either yet, and the camp's sheet has to find its way past them.

import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import type { PageConfig, RuntimeContext } from "@scheniders/shared";
import "../../index";
import { getSection } from "../../_registry";
import { RenderPage } from "../../RenderSection";
import type { SectionRenderContext } from "../../_types";
import { withFindingSections } from "../../default-pages";
import type { Product } from "../../types";
import { SHEET } from "./kashta/desert";

const products = ["خيمة", "منقلة", "فانوس"].map(
  (name, i) => ({ id: `p${i}`, slug: `p${i}`, name, price: 10_000, image_url: `/${i}.jpg`, stock_quantity: 5, reserved_quantity: 0 }) as unknown as Product,
);

const page = withFindingSections(
  { page_id: "home", sections: ["camp_hours", "product_grid", "photo_ask"].map((type) => ({ id: type, type, enabled: true, base: getSection(type)?.defaultProps })) } as unknown as PageConfig,
  { adsShelf: true, seenLately: true, moreProducts: true, questions: false },
);

it.each([
  ["product_grid", {}],
  ["ad_products", { ads: products }],
  ["seen_lately", { seen: products }],
  ["ad_products", { ads: products, seen: products }],
])("the sheet over the camp is the %s part", (type, finding) => {
  const renderCtx = { tenant: { id: "t1", slug: "shop", name: "متجر", contact_phone: null }, products, categories: [], finding } as unknown as SectionRenderContext;
  const runtime = { page_id: "home", locale: "ar", breakpoint: "mobile", audience_segments: [], ab_test_arms: {}, now: new Date("2026-12-25T09:00:00Z") } as unknown as RuntimeContext;
  const root = document.createElement("div");
  root.dataset.storeRoot = "";
  root.innerHTML = renderToStaticMarkup(<RenderPage page={page} runtime={runtime} renderCtx={renderCtx} />);
  const sheets = [...root.querySelectorAll(SHEET)];
  expect(sheets.map((box) => box.firstElementChild?.getAttribute("data-section-type"))).toEqual([type]);
});
