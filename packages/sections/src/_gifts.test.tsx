// The Gifts pieces: the occasion tiles and their honesty, the gift row, the
// gift flow's teaser and product button (with a size or colour to pick
// first), the extras, the payment choices a store allows, the ready
// messages, the catalogue's gift cards, and the live card's escaping and
// 140 cap. (Static markup only; this package has no DOM library.)

import { describe, expect, it } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { GIFT_ANONYMOUS_SIGNATURE, GIFT_MESSAGE_MAX, normalizeGiftMessage } from "@scheniders/shared";
import { StoreBaseProvider } from "./helpers/store-context";
import { giftExtras, giftProducts, toGiftItem } from "./helpers/gift-items";
import { giftString } from "./helpers/gift-strings";
import occasion_picker, { resolveOccasionTiles } from "./occasion_picker";
import gift_flow, { giftPayers, readyMessages } from "./gift_flow";
import product_grid from "./product_grid";
import { LiveCard, emptyForm, messagesFor, whenText } from "./gift_flow.client";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import type { Product } from "./types";

function product(id: string, over: Partial<Product> = {}): Product {
  return {
    id,
    slug: id,
    name: `باقة ${id}`,
    price: 45000,
    stock_quantity: 10,
    reserved_quantity: 0,
    is_archived: false,
    image_url: `https://cdn.example.com/${id}.webp`,
    occasions: [],
    ...over,
  };
}

const peony = product("peony", { occasions: ["birthday", "love"] });
const white = product("white", { occasions: ["baby", "grad", "love"], image_url: null });
const tulips = product("tulips", { occasions: ["baby"], stock_quantity: 0 });
const candles = product("candles", { gift_addon: true, price: 35000, occasions: ["birthday"] });
const shirt = product("shirt", { sold_by_variant: true, occasions: ["grad"] });
const sized = product("sized", {
  occasions: ["birthday"],
  variants: [
    { id: "sized-s", product_id: "sized", name: "صغيرة", price: 30000, stock_quantity: 4 },
    { id: "sized-l", product_id: "sized", name: "كبيرة", price: 60000, stock_quantity: 0 },
  ],
});
const box = product("box", { box_slots: 4, box_category_id: "chocolates" });

const runtime = {
  page_id: "home" as const,
  breakpoint: "mobile" as const,
  locale: "ar" as const,
  audience_segments: [],
  ab_test_arms: {},
  now: new Date("2026-11-29T00:00:00Z"),
};

function ctxWith(over: Partial<SectionRenderContext> = {}): SectionRenderContext {
  return {
    tenant: { id: "t1", business_name: "بنفسج" } as never,
    runtime,
    products: [tulips, peony, white, candles, shirt],
    categories: [],
    ...over,
  } as SectionRenderContext;
}

function renderSection<P>(def: SectionDefinition<P>, props: NoInfer<P>, ctx: Partial<SectionRenderContext> = {}): string {
  return renderToStaticMarkup(
    <StoreBaseProvider base="">{React.createElement(def.render, { props, ctx: ctxWith(ctx) })}</StoreBaseProvider>,
  );
}

describe("gift items", () => {
  it("leaves the extras out of the gifts and puts what is in stock first", () => {
    expect(giftProducts(ctxWith().products).map((p) => p.id)).toEqual(["peony", "white", "shirt", "tulips"]);
    expect(toGiftItem(shirt, "ar").soldByVariant).toBe(true);
    expect(toGiftItem(sized, "ar").soldByVariant).toBe(true);
    expect(toGiftItem(tulips, "ar").soldOut).toBe(true);
  });

  it("offers as an extra only what is bought as it is", () => {
    const sizedExtra = { ...sized, id: "sized-extra", gift_addon: true };
    const boxExtra = { ...box, id: "box-extra", gift_addon: true };
    const shirtExtra = { ...shirt, id: "shirt-extra", gift_addon: true };
    // The checkout refuses a line without its size or colour, and a box
    // is filled in its builder: neither fits the sheet's one tap.
    expect(giftExtras([candles, sizedExtra, boxExtra, shirtExtra]).map((p) => p.id)).toEqual(["candles"]);
  });
});

describe("occasion_picker", () => {
  it("shows a tile only for an occasion some gift is tagged with, in the merchant's order", () => {
    const props = {
      ...occasion_picker.defaultProps,
      occasions: [{ occasion: "love" as const }, { occasion: "wedding" as const }, { occasion: "birthday" as const }, { occasion: "grad" as const, hidden: true }],
    };
    const tiles = resolveOccasionTiles(props, ctxWith());
    // No gift says wedding, grad is hidden, and the extra's birthday does not count.
    expect(tiles.map((t) => t.id)).toEqual(["love", "birthday"]);
  });

  it("uses the merchant's own name and photo, else the usual name and the first fitting gift's photo", () => {
    const props = {
      ...occasion_picker.defaultProps,
      occasions: [
        { occasion: "love" as const, label_i18n: { ar: "حب" }, image_url: "https://cdn.example.com/love.jpg" },
        { occasion: "baby" as const },
      ],
    };
    const [love, baby] = resolveOccasionTiles(props, ctxWith());
    expect(love).toEqual({ id: "love", label: "حب", image: "https://cdn.example.com/love.jpg" });
    // white has no photo, so the next fitting gift's photo is used.
    expect(baby).toEqual({ id: "baby", label: "مولود جديد", image: "https://cdn.example.com/tulips.webp" });
  });

  it("draws the first gifts the merchant set, with a way on to every gift", () => {
    const many = Array.from({ length: 5 }, (_, i) => product(`g${i}`, { occasions: ["birthday"] }));
    const html = renderSection(occasion_picker, { ...occasion_picker.defaultProps, limit: 3 }, { products: many });
    expect(html.match(/data-gift-card="/g)).toHaveLength(3);
    expect(html).toMatch(/<a[^>]*data-gift-see-all[^>]*href="\/products"/);
    expect(html).toContain(giftString("see_all", "ar"));
    // A store whose gifts all fit has no such link.
    expect(renderSection(occasion_picker, occasion_picker.defaultProps)).not.toContain("data-gift-see-all");
  });

  it("draws the tiles, the 'all gifts' line and a card for every gift", () => {
    const html = renderSection(occasion_picker, occasion_picker.defaultProps);
    expect(html).toContain('id="occasion"');
    expect(html.match(/data-occasion="/g)).toHaveLength(4);
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain(giftString("all_gifts", "ar"));
    expect(html.match(/data-gift-card="/g)).toHaveLength(4);
    expect(html).not.toContain('data-gift-card="candles"');
    // With no gift flow on the page, «أهديها» goes to the gift's own page.
    const open = html.match(/<a[^>]*data-gift-open="peony"[^>]*>/)?.[0] ?? "";
    expect(open).toContain('href="/products/peony"');
    // Sold out says so instead of offering it.
    expect(html).toMatch(/data-gift-card="tulips"[\s\S]*?خلصت/);
  });

  it("reads from the right in Arabic by direction, never a reversed row", () => {
    // A reversed row would leave the rest of the scrolling row out of reach.
    const ar = renderSection(occasion_picker, occasion_picker.defaultProps);
    expect(ar).toMatch(/data-occasion-picker[^>]*class="[^"]*\[direction:rtl\]/);
    expect(ar).not.toContain("flex-row-reverse");
    const en = renderSection(occasion_picker, occasion_picker.defaultProps, { runtime: { ...runtime, locale: "en" } });
    expect(en).not.toContain("[direction:rtl]");
    expect(en).not.toContain("flex-row-reverse");
  });

  it("lays the gifts out as a grid on a wide screen, in the content box", () => {
    const html = renderSection(occasion_picker, occasion_picker.defaultProps);
    expect(html).toMatch(/data-gift-rail[^>]*class="[^"]*md:grid[^"]*lg:grid-cols-4/);
    expect(html).toContain("max-w-6xl");
  });

  it("renders nothing for a store with no gifts", () => {
    expect(renderSection(occasion_picker, occasion_picker.defaultProps, { products: [candles] })).toBe("");
  });
});

describe("gift_flow", () => {
  it("offers only the payment choices the store allows, and never none", () => {
    expect(giftPayers({ pay_by_transfer: true, pay_on_delivery: true })).toEqual(["sender", "recipient"]);
    expect(giftPayers({ pay_by_transfer: true, pay_on_delivery: false })).toEqual(["sender"]);
    expect(giftPayers({ pay_by_transfer: false, pay_on_delivery: true })).toEqual(["recipient"]);
    expect(giftPayers({ pay_by_transfer: false, pay_on_delivery: false })).toEqual(["recipient"]);
  });

  it("offers the picked occasion's messages, else the gift's own, else the first ones", () => {
    const messages = readyMessages(gift_flow.defaultProps, "ar");
    const birthday = messagesFor(messages, "birthday", null);
    expect(birthday.length).toBeGreaterThan(0);
    expect(birthday.every((m) => messages.find((x) => x.text === m)?.occasion === "birthday")).toBe(true);
    const baby = messagesFor(messages, null, { occasions: ["baby"] });
    expect(baby.every((m) => messages.find((x) => x.text === m)?.occasion === "baby")).toBe(true);
    expect(messagesFor(messages, null, null)).toHaveLength(4);
    // Empty messages are dropped, not offered as blank chips.
    expect(readyMessages({ messages: [{ occasion: "eid", text_i18n: { ar: "  " } }] }, "ar")).toEqual([]);
  });

  it("says the day and the window with the language's own comma", () => {
    const today = { offset: 0, weekday: "sun" as const, from: "10:00", to: "13:00" };
    const thursday = { offset: 4, weekday: "thu" as const, from: "17:00", to: "20:00" };
    expect(whenText(today, "ar")).toBe("اليوم، 10 إلى 1 الظهر");
    expect(whenText(today, "en")).toBe("Today, 10 am–1 pm");
    // Inside the thank-you sentence: "It reaches Sara today, 10 am–1 pm."
    expect(whenText(today, "en", true)).toBe("today, 10 am–1 pm");
    expect(whenText(thursday, "en", true)).toBe("Thursday, 5–8 pm");
    expect(whenText(today, "ar", true)).toBe("اليوم، 10 إلى 1 الظهر");
  });

  it("every default ready message fits on the card", () => {
    for (const m of gift_flow.defaultProps.messages) {
      for (const text of Object.values(m.text_i18n ?? {})) expect(Array.from(text ?? "").length).toBeLessThanOrEqual(GIFT_MESSAGE_MAX);
    }
  });

  it("draws the card teaser on the home page", () => {
    const html = renderSection(gift_flow, gift_flow.defaultProps);
    expect(html).toContain("data-gift-teaser");
    expect(html).toContain("الكارت بكلامك");
    expect(html).not.toContain("data-gift-cta");
  });

  it("draws the teaser's button only where it leads somewhere", () => {
    const write = giftString("write_card", "ar");
    // A gift that can be sent now: the button opens the sheet for it.
    expect(renderSection(gift_flow, gift_flow.defaultProps)).toContain(write);
    // Every gift sold out or sold in sizes, and no occasion picker to go
    // to: a button would do nothing, so there is none.
    const unsendable = { products: [tulips, shirt] };
    expect(renderSection(gift_flow, gift_flow.defaultProps, unsendable)).not.toContain(write);
    // With the occasion picker on the page, it takes the shopper to those gifts.
    const withPicker = { ...unsendable, runtime: { ...runtime, page_section_types: ["occasion_picker", "gift_flow"] } };
    expect(renderSection(gift_flow, gift_flow.defaultProps, withPicker)).toContain(write);
  });

  it("draws «أهدي» for the product on its page, an extra included, in the page's column", () => {
    const html = renderSection(gift_flow, gift_flow.defaultProps, { product: peony });
    expect(html).toContain("data-gift-cta");
    expect(html).toContain(giftString("give_name", "ar", { name: peony.name }));
    expect(html).toMatch(/data-gift-cta[^>]*>\s*<div class="mx-auto max-w-xl"/);
    // A box of chocolates or a balloon is a gift on its own too.
    expect(renderSection(gift_flow, gift_flow.defaultProps, { product: candles })).toContain(giftString("give_name", "ar", { name: candles.name }));
    // A box is filled in its builder, not sent from the sheet.
    expect(renderSection(gift_flow, gift_flow.defaultProps, { product: box })).toBe("");
  });

  it("sends a gift in sizes or colours as the one picked, never the product alone", () => {
    const page = { ...runtime, page_id: "product" as const };
    // No picker on the page: its own list under the button, nothing chosen
    // for the shopper, the sold-out option closed.
    const alone = renderSection(gift_flow, gift_flow.defaultProps, { product: sized, runtime: page });
    expect(alone).toContain("data-gift-cta");
    expect(alone).toMatch(/<select[^>]*>[\s\S]*صغيرة[\s\S]*<\/select>/);
    expect(alone).toMatch(/<option value="sized-l" disabled="">/);
    expect(alone).not.toMatch(/<option value="sized-[sl]"[^>]*selected/);
    // In Arabic the list reads from the right (the document stays LTR).
    expect(alone).toMatch(/<div class="[^"]*\[direction:rtl\][^"]*"><label/);
    // Units held by unpaid orders are not for sale.
    const held = { ...sized, variants: (sized.variants ?? []).map((v) => ({ ...v, reserved_quantity: v.stock_quantity })) };
    expect(renderSection(gift_flow, gift_flow.defaultProps, { product: held, runtime: page })).toMatch(/<option value="sized-s" disabled="">/);
    // The button stays live, so a tap can point at the choice and say why.
    expect(alone).not.toMatch(/<button[^>]*disabled=""[^>]*>[^<]*<svg[\s\S]*?أهدي/);
    // The page's picker owns the choice when it is there.
    const withPicker = renderSection(gift_flow, gift_flow.defaultProps, {
      product: sized,
      runtime: { ...page, page_section_types: ["pdp_gallery", "pdp_variants", "gift_flow"] },
    });
    expect(withPicker).toContain("data-gift-cta");
    expect(withPicker).not.toContain("<select");
    // Every size or colour sold out: it says so and offers nothing.
    const gone = { ...sized, variants: (sized.variants ?? []).map((v) => ({ ...v, stock_quantity: 0 })) };
    expect(renderSection(gift_flow, gift_flow.defaultProps, { product: gone, runtime: page })).toContain(giftString("sold_out", "ar"));
  });
});

describe("the catalogue's gift cards", () => {
  const grid = (over: Partial<SectionRenderContext> = {}) =>
    renderSection(
      product_grid,
      { ...product_grid.defaultProps, card_style: "catalog", card_action: "gift", heading_i18n: undefined },
      { products: [peony, shirt, box], ...over },
    );

  it("opens each gift's page with «أهديها» and adds nothing to a cart", () => {
    const html = grid();
    const peonyOpen = html.match(/<a[^>]*data-gift-open="peony"[^>]*>/)?.[0] ?? "";
    expect(peonyOpen).toContain('href="/products/peony"');
    expect(html.match(/data-gift-open="/g)).toHaveLength(2);
    expect(html).toContain(giftString("give_it", "ar"));
    // A gift in sizes or colours opens its page the same way.
    expect(html).toContain('data-gift-open="shirt"');
    expect(html).not.toContain("data-catalog-add");
  });

  it("leaves every other catalogue card as it was", () => {
    const html = renderSection(product_grid, { ...product_grid.defaultProps, card_style: "catalog" }, { products: [peony] });
    expect(html).not.toContain("data-gift-open");
  });
});

describe("the live card", () => {
  const card = (over: Partial<ReturnType<typeof emptyForm>>) =>
    renderToStaticMarkup(<LiveCard form={{ ...emptyForm("recipient"), ...over }} signature={GIFT_ANONYMOUS_SIGNATURE.ar} locale="ar" bump={0} />);

  it("shows what the shopper typed as text, never as markup", () => {
    const html = card({ message: '<img src=x onerror="alert(1)"> كل سنة', to: "<b>سارة</b>" });
    expect(html).not.toContain("<img src=x");
    expect(html).not.toContain("<b>سارة</b>");
    expect(html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt; كل سنة");
    expect(html).toContain("&lt;b&gt;سارة&lt;/b&gt;");
  });

  it("signs «من شخص يحبك» when the sender hides their name", () => {
    expect(card({ anonymous: true, from: "علي" })).toContain(GIFT_ANONYMOUS_SIGNATURE.ar);
    expect(card({ anonymous: true, from: "علي" })).not.toContain("علي");
    expect(card({ from: "علي" })).toContain("من: علي");
  });

  it("holds the placeholder until the shopper writes", () => {
    expect(card({})).toContain(giftString("card_placeholder", "ar"));
  });

  it("stores at most 140 characters, counted as the shopper sees them", () => {
    const long = "ورد ".repeat(60);
    expect(Array.from(normalizeGiftMessage(long)).length).toBeLessThanOrEqual(GIFT_MESSAGE_MAX);
    // Emoji are one character each, not two.
    expect(Array.from(normalizeGiftMessage("🌷".repeat(150)))).toHaveLength(GIFT_MESSAGE_MAX);
  });
});
