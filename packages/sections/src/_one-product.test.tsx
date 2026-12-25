// @vitest-environment jsdom
// =====================================================================
// One Product template sections (T1): the colour hero, the pinned story,
// the number tiles and the express offer cards.
// =====================================================================

import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import type { LocaleCode } from "@scheniders/shared";
import { StoreBaseProvider } from "./helpers/store-context";
import hero_color_block from "./hero_color_block";
import scroll_story from "./scroll_story";
import numbers_stat_strip from "./numbers_stat_strip";
import pdp_direct_order from "./pdp_direct_order";
import sticky_cta_bar from "./sticky_cta_bar";
import type { Props as StickyProps } from "./sticky_cta_bar";
import {
  EXPRESS_IRAQ_PDP_PROPS,
  IRAQ_DRAFT_STICKY_PROPS,
  plainProduct,
  productCtx,
  productRuntime,
  saleProduct,
} from "./_pdp-fixtures";
import type { Product } from "./types";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function inLocale(product: Product | undefined, locale: LocaleCode) {
  return productCtx(product, { runtime: { ...productRuntime, locale } });
}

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

  it("holds a full screen only when it has a photo to show", () => {
    const withPhoto = mount(<Hero props={hero_color_block.defaultProps} ctx={productCtx(plainProduct)} />);
    expect(withPhoto.container.querySelector("section")?.className).toContain("min-h-[max(600px");
    cleanup();
    const noPhoto = mount(
      <Hero
        props={{ ...hero_color_block.defaultProps, headline_i18n: { ar: "اختار منتجك" } }}
        ctx={productCtx({ ...plainProduct, image_url: "" })}
      />,
    );
    expect(noPhoto.container.querySelector("section")?.className).not.toContain("min-h-[max(600px");
    expect(noPhoto.container.querySelector("img")).toBeNull();
  });

  it("keeps the headline on the reading side", () => {
    const ar = mount(<Hero props={hero_color_block.defaultProps} ctx={inLocale(plainProduct, "ar")} />);
    expect(ar.getByRole("heading", { level: 2 }).className).toContain("ml-auto");
    cleanup();
    const en = mount(<Hero props={hero_color_block.defaultProps} ctx={inLocale(plainProduct, "en")} />);
    expect(en.getByRole("heading", { level: 2 }).className).not.toContain("ml-auto");
  });

  it("mirrors the floating pictures in Arabic", () => {
    const props = { ...hero_color_block.defaultProps, decor_images: ["https://cdn.example.com/leaf.png"] };
    const ar = mount(<Hero props={props} ctx={inLocale(plainProduct, "ar")} />);
    expect(ar.container.querySelector('img[alt=""]')?.className).toContain("right-[6%]");
    cleanup();
    const en = mount(<Hero props={props} ctx={inLocale(plainProduct, "en")} />);
    expect(en.container.querySelector('img[alt=""]')?.className).toContain("left-[6%]");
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

  it("reads from the right in Arabic: the words, the badge corner and the first dot", () => {
    const props = {
      ...scroll_story.defaultProps,
      steps: [
        { title_i18n: { ar: "حط الفواكه", en: "Add the fruit" }, badge_value: "30" },
        { title_i18n: { ar: "اشربه", en: "Drink it" } },
      ],
    };
    const ar = mount(<Story props={props} ctx={inLocale(plainProduct, "ar")} />);
    expect(ar.container.querySelector("li > div")?.className).toContain("items-end text-right");
    expect(ar.container.querySelector("bdi")?.parentElement?.className).toContain("left-0");
    expect(ar.container.querySelector('[aria-hidden="true"]')?.className).toContain("flex-row-reverse");
    cleanup();
    const en = mount(<Story props={props} ctx={inLocale(plainProduct, "en")} />);
    expect(en.container.querySelector("li > div")?.className).not.toContain("text-right");
    expect(en.container.querySelector("bdi")?.parentElement?.className).toContain("right-0");
    expect(en.container.querySelector('[aria-hidden="true"]')?.className).not.toContain("flex-row-reverse");
  });
});

describe("numbers_stat_strip tiles", () => {
  const Strip = numbers_stat_strip.render;

  it("draws one tile per number and lets an odd last tile span the row", () => {
    const view = mount(
      <Strip
        props={{
          ...numbers_stat_strip.defaultProps,
          layout: "tiles",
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

  it("starts the loud first tile at the top right in Arabic", () => {
    const props = {
      ...numbers_stat_strip.defaultProps,
      layout: "tiles" as const,
      items: [
        { value: "30", label_i18n: { ar: "ثانية للعصير", en: "seconds a juice" } },
        { value: "6", label_i18n: { ar: "شفرات", en: "blades" } },
      ],
    };
    const ar = mount(<Strip props={props} ctx={inLocale(plainProduct, "ar")} />);
    expect(ar.container.querySelector(".grid")?.className).toContain("[direction:rtl]");
    cleanup();
    const en = mount(<Strip props={props} ctx={inLocale(plainProduct, "en")} />);
    expect(en.container.querySelector(".grid")?.className).not.toContain("[direction:rtl]");
  });

  it("still renders nothing without numbers", () => {
    const view = mount(
      <Strip props={{ ...numbers_stat_strip.defaultProps, layout: "tiles" }} ctx={productCtx(plainProduct)} />,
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

  it("mirrors each card for Arabic: the check on the right, the total on the left", () => {
    const ar = mount(<Order props={props} ctx={inLocale(tiered, "ar")} />);
    const arCard = ar.getAllByRole("radio")[0].closest("label");
    expect(arCard?.className).toContain("flex-row-reverse");
    expect(ar.container.querySelector('[data-layer="offer-cards"] legend')?.className).toContain("text-right");
    cleanup();
    const en = mount(<Order props={props} ctx={inLocale(tiered, "en")} />);
    expect(en.getAllByRole("radio")[0].closest("label")?.className).not.toContain("flex-row-reverse");
  });

  it("counts the pieces the way each language does, number first", () => {
    const pair = { ...tiered, price_tiers: [{ min_quantity: 2, max_quantity: null, price: 15000 }] };
    const lineOf = (locale: "ar" | "en" | "ku") => {
      const view = mount(<Order props={props} ctx={inLocale(pair, locale)} />);
      const line = view.getAllByRole("radio")[1].closest("label")?.querySelector(".font-bk-display");
      const read = { words: line?.textContent, className: line?.className };
      cleanup();
      return read;
    };
    expect(lineOf("ar").words).toBe("قطعتين");
    expect(lineOf("en").words).toBe("2 pieces");
    // «2 دانە» in a page that lays out left to right: without its own reading
    // direction the 2 lands after the word.
    expect(lineOf("ku")).toEqual({ words: "2 دانە", className: expect.stringContaining("[unicode-bidi:plaintext]") });
  });

  it("draws nothing for a product without price breaks", () => {
    const view = mount(<Order props={props} ctx={productCtx(plainProduct)} />);
    expect(view.container.querySelector('[data-layer="offer-cards"]')).toBeNull();
  });
});

describe("sticky bar beside the colour hero", () => {
  const Bar = sticky_cta_bar.render;
  const Hero = hero_color_block.render;
  const props: StickyProps = { ...IRAQ_DRAFT_STICKY_PROPS, show_product_price: true, hide_with: "hero_button" };
  const hiddenBar = (root: ParentNode) => root.querySelector('[inert], [aria-hidden="true"].fixed');

  /** Reports the watched element on or off screen when the test says so. */
  function stubObserver() {
    const watchers: ((entries: { isIntersecting: boolean }[]) => void)[] = [];
    class Observer {
      constructor(private readonly cb: (entries: { isIntersecting: boolean }[]) => void) {}
      observe() {
        watchers.push(this.cb);
      }
      disconnect() {}
    }
    vi.stubGlobal("IntersectionObserver", Observer);
    return (isIntersecting: boolean) => act(() => watchers.forEach((cb) => cb([{ isIntersecting }])));
  }

  it("is hidden from the first paint, so it never flashes over the hero's button", () => {
    const html = renderToStaticMarkup(
      <StoreBaseProvider base="/s/fixture-store">
        <Bar props={props} ctx={productCtx(plainProduct)} />
      </StoreBaseProvider>,
    );
    expect(html).toContain("translate-y-full");
  });

  it("comes in once the hero's button leaves the screen", () => {
    const report = stubObserver();
    const view = mount(
      <>
        <Hero props={hero_color_block.defaultProps} ctx={productCtx(plainProduct)} />
        <Bar props={props} ctx={productCtx(plainProduct)} />
      </>,
    );
    report(true);
    expect(hiddenBar(view.container)).not.toBeNull();
    report(false);
    expect(hiddenBar(view.container)).toBeNull();
  });

  it("shows right away on a page without the hero's button", () => {
    stubObserver();
    const view = mount(<Bar props={props} ctx={productCtx(plainProduct)} />);
    expect(hiddenBar(view.container)).toBeNull();
  });
});
