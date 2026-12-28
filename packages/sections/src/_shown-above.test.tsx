// @vitest-environment jsdom
// A page does not offer one product twice: a section says which products it
// shows (`SectionDefinition.shows`), and a shelf further down that asks for it
// (`query.skip_shown`) goes on with the rest.

import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import type { SectionInstance } from "@scheniders/shared";
import { StoreBaseProvider } from "./helpers/store-context";
import { pageContexts, RenderPage } from "./RenderSection";
import type { SectionRenderContext } from "./_types";
import type { Product } from "./types";
import "./index";

const good = (id: string, price: number): Product =>
  ({ id, slug: id, name: id, price, image_url: `https://shop.example/${id}.jpg`, stock_quantity: 5, category_id: null, created_at: "2026-12-01T00:00:00Z" }) as unknown as Product;
/** Eight products under no kind of their own: the desk takes six, the dearest first. */
const GOODS = ["chair", "mouse", "keyboard", "headset", "mic", "pad", "lamp", "cable"].map((id, i) => good(id, 90_000 - i * 1_000));

const section = (id: string, type: string, base: Record<string, unknown> = {}, over: Partial<SectionInstance> = {}): SectionInstance =>
  ({ id, type, enabled: true, base, ...over }) as SectionInstance;
const desk = section("desk", "setup_builder", { items: [] });
const shelf = (over: Record<string, unknown> = {}, query: Record<string, unknown> = {}, id = "shelf") =>
  section(id, "product_grid", { mode: "auto", query: { sort: "newest", limit: 10, skip_shown: true, ...query }, look_id: "t2_nightdesk", card_style: "catalog", see_all_href: "/products", see_all_label_i18n: { ar: "شوف الكل" }, ...over });

const runtime = { page_id: "home", breakpoint: "mobile", locale: "ar", audience_segments: [], ab_test_arms: {}, now: new Date("2026-12-28T00:00:00Z") } as unknown as SectionRenderContext["runtime"];
const ctxOf = (over: Record<string, unknown> = {}) =>
  ({ tenant: { id: "t1", slug: "shop", business_name: "متجر" }, products: GOODS, categories: [], category_product_ids: {}, ...over }) as unknown as Omit<SectionRenderContext, "runtime">;

/** What the page draws of these sections: the products on the shelf, and its link to all of them. */
function drawn(sections: SectionInstance[], over: Record<string, unknown> = {}) {
  const { container } = render(
    <StoreBaseProvider base="">
      <RenderPage page={{ sections } as never} runtime={runtime} renderCtx={ctxOf(over)} />
    </StoreBaseProvider>,
  );
  const grids = [...container.querySelectorAll("[data-section-type=product_grid]")];
  return {
    shelves: grids.map((grid) => [...new Set([...grid.querySelectorAll('a[href^="/products/"]')].map((a) => a.getAttribute("href")?.split("/").pop()))]),
    seeAll: container.querySelector('a[href="/products"]') !== null,
  };
}

afterEach(cleanup);

describe("a shelf under a section that says what it shows", () => {
  it("goes on with the rest of the shop", () => {
    expect(drawn([desk, shelf()]).shelves).toEqual([["lamp", "cable"]]);
  });

  it("shows everything where it stands first, or was not asked to skip", () => {
    const all = GOODS.map((p) => p.id);
    expect(drawn([shelf(), desk]).shelves).toEqual([all]);
    cleanup();
    expect(drawn([desk, shelf({}, { skip_shown: undefined })]).shelves).toEqual([all]);
  });

  it("reads nothing off a section the page does not draw", () => {
    const all = GOODS.map((p) => p.id);
    expect(drawn([{ ...desk, enabled: false }, shelf()]).shelves).toEqual([all]);
    cleanup();
    // One part is no set: the desk stays away.
    expect(drawn([desk, shelf()], { products: GOODS.slice(0, 1) }).shelves).toEqual([["chair"]]);
  });

  it("leaves the page when nothing is left for it", () => {
    expect(drawn([desk, shelf()], { products: GOODS.slice(0, 5) }).shelves.flat()).toEqual([]);
  });

  it("keeps what the merchant picked by hand, and fills up with the rest", () => {
    expect(drawn([desk, shelf({ mode: "manual", manual_product_ids: ["chair", "cable"] })]).shelves).toEqual([["chair", "cable"]]);
    cleanup();
    expect(drawn([desk, shelf({ mode: "mixed", pinned_product_ids: ["mouse"] })]).shelves).toEqual([["mouse", "lamp", "cable"]]);
  });

  it("does not take back what was shown to finish its row", () => {
    expect(drawn([desk, shelf({}, { limit: 4, fill_from_all: true })]).shelves).toEqual([["lamp", "cable"]]);
  });

  it("offers the whole shop only while there is more of it", () => {
    expect(drawn([desk, shelf()]).seeAll).toBe(false);
    cleanup();
    expect(drawn([desk, shelf({}, { limit: 1 })]).seeAll).toBe(true);
    cleanup();
    // The home page loads the newest of a large shop: there is more.
    expect(drawn([desk, shelf()], { products_partial: true }).seeAll).toBe(true);
    cleanup();
    expect(drawn([shelf()]).seeAll).toBe(false);
  });
});

describe("pageContexts", () => {
  it("tells each section what stands above it, and leaves a page where nothing says so as it was", () => {
    const ctx = ctxOf();
    const [first, second, third] = pageContexts([desk, shelf(), shelf({}, {}, "last")], runtime, ctx);
    expect(first).toBe(ctx);
    expect([...(second.shown_above ?? [])]).toEqual(["chair", "mouse", "keyboard", "headset", "mic", "pad"]);
    expect(third).toBe(second);
    expect(pageContexts([shelf(), shelf()], runtime, ctx).every((own) => own === ctx)).toBe(true);
  });
});
