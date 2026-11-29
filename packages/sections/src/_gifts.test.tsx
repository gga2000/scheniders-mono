// The Gifts pieces: the occasion tiles and their honesty, the gift row, the
// gift flow's teaser and product button, the payment choices a store
// allows, the ready messages, and the live card's escaping and 140 cap.
// (Static markup only; this package has no DOM library.)

import { describe, expect, it } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { GIFT_ANONYMOUS_SIGNATURE, GIFT_MESSAGE_MAX, normalizeGiftMessage } from "@scheniders/shared";
import { StoreBaseProvider } from "./helpers/store-context";
import { giftProducts, toGiftItem } from "./helpers/gift-items";
import { giftString } from "./helpers/gift-strings";
import occasion_picker, { resolveOccasionTiles } from "./occasion_picker";
import gift_flow, { giftPayers, readyMessages } from "./gift_flow";
import { LiveCard, emptyForm, messagesFor } from "./gift_flow.client";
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
    expect(toGiftItem(tulips, "ar").soldOut).toBe(true);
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

  it("runs the tiles and the row from the right in Arabic only", () => {
    expect(renderSection(occasion_picker, occasion_picker.defaultProps)).toMatch(/data-gift-rail[^>]*class="[^"]*flex-row-reverse/);
    const en = renderSection(occasion_picker, occasion_picker.defaultProps, { runtime: { ...runtime, locale: "en" } });
    expect(en).not.toMatch(/data-gift-rail[^>]*class="[^"]*flex-row-reverse/);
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

  it("draws «أهدي» for the product on its page, and nothing for a product bought by variant or an extra", () => {
    const html = renderSection(gift_flow, gift_flow.defaultProps, { product: peony });
    expect(html).toContain("data-gift-cta");
    expect(html).toContain(giftString("give_name", "ar", { name: peony.name }));
    expect(renderSection(gift_flow, gift_flow.defaultProps, { product: shirt })).not.toContain("data-gift-cta");
    expect(renderSection(gift_flow, gift_flow.defaultProps, { product: candles })).not.toContain("data-gift-cta");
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
