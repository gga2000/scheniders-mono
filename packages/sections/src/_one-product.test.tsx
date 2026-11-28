// @vitest-environment jsdom
// =====================================================================
// One Product template sections (T1): the colour hero, the pinned story,
// the numbers bento and the express offer cards.
// =====================================================================

import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { StoreBaseProvider } from "./helpers/store-context";
import hero_color_block from "./hero_color_block";
import scroll_story from "./scroll_story";
import numbers_stat_strip from "./numbers_stat_strip";
import pdp_direct_order from "./pdp_direct_order";
import { EXPRESS_IRAQ_PDP_PROPS, plainProduct, productCtx, saleProduct } from "./_pdp-fixtures";
import type { Product } from "./types";

afterEach(cleanup);

function mount(node: React.ReactNode) {
  return render(<StoreBaseProvider base="/s/fixture-store">{node}</StoreBaseProvider>);
}

const tiered: Product = {
  ...plainProduct,
  price_tiers: [
    { min_quantity: 2, max_quantity: 2, price: 16000 },
    { min_quantity: 3, max_quantity: null, price: 15000 },
  ],
};

describe("hero_color_block", () => {
  const Hero = hero_color_block.render;

  it("falls back to the product's own name and shows its live price", () => {
    const view = mount(<Hero props={hero_color_block.defaultProps} ctx={productCtx(saleProduct)} />);
    expect(view.getByRole("heading", { level: 2 }).textContent).toBe(saleProduct.name);
    expect(view.container.textContent).toContain("25,000");
    // On sale: the compare-at price is struck through beside it.
    expect(view.container.querySelector("s")?.textContent).toContain("32,000");
    expect(view.getByRole("link", { name: /اطلب هسه/ }).getAttribute("href")).toBe("#direct-order");
  });

  it("marks its order button so the sticky bar steps aside, only when it points at the form", () => {
    const own = mount(<Hero props={hero_color_block.defaultProps} ctx={productCtx(plainProduct)} />);
    expect(own.getByRole("link", { name: /اطلب هسه/ }).hasAttribute("data-sticky-cta-twin")).toBe(true);
    cleanup();
    const away = mount(
      <Hero props={{ ...hero_color_block.defaultProps, cta_href: "/products" }} ctx={productCtx(plainProduct)} />,
    );
    expect(away.getByRole("link", { name: /اطلب هسه/ }).hasAttribute("data-sticky-cta-twin")).toBe(false);
  });

  it("renders nothing with neither a headline nor a product", () => {
    const view = mount(<Hero props={hero_color_block.defaultProps} ctx={productCtx(undefined)} />);
    expect(view.container.innerHTML).toBe("");
  });

  it("links WhatsApp only when asked to", () => {
    const off = mount(<Hero props={hero_color_block.defaultProps} ctx={productCtx(plainProduct)} />);
    expect(off.container.querySelector('a[href^="https://wa.me/"]')).toBeNull();
    cleanup();
    const on = mount(
      <Hero
        props={{
          ...hero_color_block.defaultProps,
          secondary_cta_kind: "whatsapp",
          secondary_cta_label_i18n: { ar: "اطلب عبر واتساب" },
        }}
        ctx={productCtx(plainProduct)}
      />,
    );
    expect(on.container.querySelector('a[href^="https://wa.me/964"]')).not.toBeNull();
  });
});

describe("scroll_story", () => {
  const Story = scroll_story.render;

  it("ships empty and renders nothing until the merchant writes steps", () => {
    expect(scroll_story.defaultProps.steps).toEqual([]);
    const view = mount(<Story props={scroll_story.defaultProps} ctx={productCtx(plainProduct)} />);
    expect(view.container.innerHTML).toBe("");
  });

  it("puts the first step on stage and keeps every step in the markup", () => {
    const view = mount(
      <Story
        props={{
          ...scroll_story.defaultProps,
          steps: [
            { title_i18n: { ar: "حط الفواكه" } },
            { title_i18n: { ar: "دوس الزر" }, badge_value: "30", badge_label_i18n: { ar: "ثانية" } },
            { title_i18n: { ar: "اشربه" } },
            { title_i18n: { ar: "" } },
          ],
        }}
        ctx={productCtx(plainProduct)}
      />,
    );
    const items = view.container.querySelectorAll("li");
    // The untitled step is dropped: a step needs words.
    expect(items).toHaveLength(3);
    expect(items[0].getAttribute("aria-current")).toBe("step");
    expect(items[1].getAttribute("aria-current")).toBeNull();
    expect(view.container.textContent).toContain("ثانية");
    // Three screens of travel for three steps.
    expect(view.container.querySelector("section")?.className).toContain("h-[300svh]");
  });
});

describe("numbers_stat_strip bento", () => {
  const Strip = numbers_stat_strip.render;

  it("draws one tile per number and lets an odd last tile span the row", () => {
    const view = mount(
      <Strip
        props={{
          ...numbers_stat_strip.defaultProps,
          layout: "bento",
          items: [
            { value: "30", label_i18n: { ar: "ثانية للعصير" } },
            { value: "6", label_i18n: { ar: "شفرات" } },
            { value: "15", label_i18n: { ar: "عصير بالشحنة" } },
          ],
        }}
        ctx={productCtx(plainProduct)}
      />,
    );
    const tiles = view.container.querySelectorAll(".grid > div");
    expect(tiles).toHaveLength(3);
    expect(tiles[2].className).toContain("col-span-2");
  });

  it("still renders nothing without numbers", () => {
    const view = mount(
      <Strip props={{ ...numbers_stat_strip.defaultProps, layout: "bento" }} ctx={productCtx(plainProduct)} />,
    );
    expect(view.container.innerHTML).toBe("");
  });
});

describe("pdp_direct_order express offer cards", () => {
  const Order = pdp_direct_order.render;
  const props = { ...EXPRESS_IRAQ_PDP_PROPS, offer_cards: true };

  it("shows one card per real price break, with the saving", () => {
    const view = mount(<Order props={props} ctx={productCtx(tiered)} />);
    const cards = view.getAllByRole("radio");
    expect(cards).toHaveLength(3);
    expect((cards[0] as HTMLInputElement).checked).toBe(true);
    // 3 × 18,000 = 54,000 at the base price; the tier total is 45,000.
    const third = cards[2].closest("label");
    expect(third?.textContent).toContain("45,000");
    expect(third?.textContent).toContain("9,000");
  });

  it("choosing a card sets the quantity the form totals with", () => {
    const view = mount(<Order props={props} ctx={productCtx(tiered)} />);
    fireEvent.click(view.getAllByRole("radio")[2]);
    expect((view.getAllByRole("radio")[2] as HTMLInputElement).checked).toBe(true);
    const form = view.container.querySelector("#direct-order");
    expect(form?.textContent).toContain("45,000");
  });

  it("draws nothing for a product without price breaks", () => {
    const view = mount(<Order props={props} ctx={productCtx(plainProduct)} />);
    expect(view.container.querySelector('[data-layer="offer-cards"]')).toBeNull();
  });
});
