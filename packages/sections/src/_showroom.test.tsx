// The Showroom pieces: the room hero with and without the merchant's photo,
// the piece cards with their size and making time, the calm product title,
// the "will it fit?" drawing and its scale, the order steps, the ask pill,
// and the short "completes the room" list.
// (Static markup only; this package has no DOM library.)

import { describe, expect, it } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StoreBaseProvider } from "./helpers/store-context";
import { FIT_LABEL_EDGE, fitLayout, labelStart, placeFit, shownSize, PERSON_CM } from "./helpers/fit-scale";
import shop_the_look from "./shop_the_look";
import product_grid from "./product_grid";
import pdp_info_block from "./pdp_info_block";
import fit_preview from "./fit_preview";
import order_timeline, { timelineSteps } from "./order_timeline";
import ask_pill from "./ask_pill";
import category_grid from "./category_grid";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import type { Category, Product } from "./types";

function product(id: string, over: Partial<Product> = {}): Product {
  return {
    id,
    slug: id,
    name: `قطعة ${id}`,
    price: 450000,
    stock_quantity: 3,
    reserved_quantity: 0,
    is_archived: false,
    image_url: `https://cdn.example.com/${id}.webp`,
    ...over,
  };
}

const sofa = product("sofa", {
  name: "كنبة مخمل",
  category_id: "living",
  dimensions: { width_cm: 230, depth_cm: 96, height_cm: 85 },
  made_to_order: true,
  lead_days_min: 10,
  lead_days_max: 14,
});
const chair = product("chair", { name: "كرسي", category_id: "living" });
const bed = product("bed", { name: "سرير", category_id: "bedroom" });
const lamp = product("lamp", { name: "إضاءة", category_id: "living", stock_quantity: 0 });

const runtime = {
  page_id: "home" as const,
  breakpoint: "mobile" as const,
  locale: "ar" as const,
  audience_segments: [],
  ab_test_arms: {},
  now: new Date("2026-11-29T00:00:00Z"),
};

const withWhatsapp = { id: "t1", business_name: "دار", store_config_v2: { commerce: { whatsapp_number: "07701234567" } } };

function ctxWith(over: Partial<SectionRenderContext> = {}): SectionRenderContext {
  return {
    tenant: { id: "t1", business_name: "دار" } as never,
    runtime,
    products: [sofa, chair, bed, lamp],
    categories: [],
    category_product_ids: { living: ["sofa", "chair", "lamp"], bedroom: ["bed"] },
    ...over,
  } as SectionRenderContext;
}

function renderSection<P>(def: SectionDefinition<P>, props: NoInfer<P>, ctx: Partial<SectionRenderContext> = {}): string {
  return renderToStaticMarkup(
    <StoreBaseProvider base="">{React.createElement(def.render, { props, ctx: ctxWith(ctx) })}</StoreBaseProvider>,
  );
}

describe("room hero", () => {
  const title = { ar: "اختار قطعتك وشوفها ببيتك.", en: "Pick your piece." };

  it("shows the headline alone until the merchant adds a room photo", () => {
    const html = renderSection(shop_the_look, { ...shop_the_look.defaultProps, layout: "hero", title_i18n: title });
    expect(html).toContain("data-room-hero");
    expect(html).toContain("قطعتك");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("data-look-spot");
  });

  it("places the merchant's pieces on their own photo", () => {
    const html = renderSection(shop_the_look, {
      ...shop_the_look.defaultProps,
      layout: "hero",
      title_i18n: title,
      image_url: "https://cdn.example.com/room.jpg",
      hotspots: [
        { product_id: "sofa", x: 40, y: 60 },
        { product_id: "gone-from-store", x: 70, y: 30 },
      ],
    });
    expect(html).toContain("room.jpg");
    expect(html.match(/data-look-spot="/g)).toHaveLength(1);
    expect(html).toContain('data-look-spot="sofa"');
  });
});

describe("rooms", () => {
  it("fills a card with the room's own photo, else stands its first piece whole, else stays plain", () => {
    const room = (id: string, image_url: string | null, i: number) =>
      ({ id, slug: id, name: id, name_ar: id, name_en: null, image_url, display_order: i, is_visible: true }) as Category;
    const html = renderSection(
      category_grid,
      { ...category_grid.defaultProps, layout: "rooms" },
      { categories: [room("living", "https://cdn.example.com/living.jpg", 0), room("bedroom", null, 1), room("empty", null, 2)], category_product_ids: { living: ["sofa"], bedroom: ["bed"], empty: [] } },
    );
    expect(html).toMatch(/data-room="living" data-room-photo="room"/);
    expect(html).toMatch(/data-room="bedroom" data-room-photo="piece"/);
    expect(html).toMatch(/data-room="empty" data-room-photo="none"/);
  });
});

describe("showroom cards", () => {
  it("give each piece its real size and making time, and tag only what is true", () => {
    const html = renderSection(product_grid, {
      ...product_grid.defaultProps,
      mode: "auto",
      card_style: "showroom",
      query: { sort: "newest", limit: 6, sold_out_last: true },
    });
    expect(html).toMatch(/data-showroom-card="sofa"[\s\S]*230 × 96 سم/);
    expect(html).toContain("تنصنع خلال 10 إلى 14 يوم");
    expect(html).toContain('data-showroom-tag="made_to_order"');
    expect(html).toContain('data-showroom-tag="sold_out"');
    // The chair has no size and is not made to order: no line, no tag.
    const chairCard = html.split('data-showroom-card="chair"')[1]?.split("data-showroom-card=")[0] ?? "";
    expect(chairCard).not.toContain("data-showroom-size");
    expect(chairCard).not.toContain("data-showroom-tag");
  });

  it("stand one big piece per row on a phone in the catalogue too", () => {
    const html = renderSection(product_grid, {
      ...product_grid.defaultProps,
      mode: "auto",
      card_style: "showroom",
      catalog_controls: true,
      catalog_page_size: 12,
      query: { sort: "newest", limit: 48, sold_out_last: true },
    });
    expect(html).toContain('data-showroom-card="sofa"');
    expect(html).toContain('class="grid grid-cols-1 gap-3.5 md:grid-cols-2"');
    expect(html).not.toContain("xl:grid-cols-5");
  });

  it("lists only the piece's own room on its page", () => {
    const html = renderSection(
      product_grid,
      {
        ...product_grid.defaultProps,
        mode: "auto",
        layout: "list",
        query: { sort: "newest", limit: 3, sold_out_last: true, same_category: true },
        heading_i18n: { ar: "تكمّل الغرفة", en: "Completes the room" },
      },
      { product: sofa, runtime: { ...runtime, page_id: "product" } },
    );
    expect(html).toContain("data-product-list");
    expect(html).toContain('data-list-row="chair"');
    expect(html).not.toContain('data-list-row="bed"');
    expect(html).not.toContain('data-list-row="sofa"');
  });

  it("finishes a short row with the shop's other pieces, the room's first", () => {
    const html = renderSection(
      product_grid,
      {
        ...product_grid.defaultProps,
        mode: "auto",
        layout: "list",
        query: { sort: "newest", limit: 2, sold_out_last: true, same_category: true, fill_from_all: true },
      },
      { product: sofa, runtime: { ...runtime, page_id: "product" } },
    );
    const rows = [...html.matchAll(/data-list-row="([^"]+)"/g)].map((m) => m[1]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toBe("chair");
    expect(rows).not.toContain("sofa");
  });
});

describe("calm product title", () => {
  it("adds the making time only for a made-to-order piece", () => {
    const calm = { ...pdp_info_block.defaultProps, layout: "calm" as const };
    expect(renderSection(pdp_info_block, calm, { product: sofa })).toContain("data-pdp-lead");
    expect(renderSection(pdp_info_block, calm, { product: chair })).not.toContain("data-pdp-lead");
  });

  it("keeps to the product page's column and reads from the reader's side", () => {
    const calm = { ...pdp_info_block.defaultProps, layout: "calm" as const };
    const html = renderSection(pdp_info_block, calm, { product: sofa });
    expect(html).toContain("max-w-xl");
    expect(html).toContain("[direction:rtl]");
    expect(html).not.toContain("flex-row-reverse");
  });

  it("says no \"only a few left\" beside a making time", () => {
    const calm = { ...pdp_info_block.defaultProps, layout: "calm" as const, show_stock_urgency: true };
    expect(renderSection(pdp_info_block, calm, { product: { ...chair, stock_quantity: 2 } })).toContain("باقي 2 بس");
    expect(renderSection(pdp_info_block, calm, { product: { ...sofa, stock_quantity: 2 } })).not.toContain("باقي");
  });
});

describe("will it fit?", () => {
  it("scales the piece and a 170 cm person into the same box", () => {
    const fit = fitLayout({ width_cm: 230, depth_cm: 96, height_cm: 85 }, { width: 300, height: 200, gap: 20 });
    expect(fit).not.toBeNull();
    if (!fit) return;
    expect(fit.personHeight).toBeCloseTo(PERSON_CM * fit.scale, 0);
    expect(fit.pieceWidth + fit.personWidth).toBeLessThanOrEqual(280.5);
    expect(fit.personHeight).toBeLessThanOrEqual(200);
    expect(fit.pieceHeight / fit.personHeight).toBeCloseTo(85 / 170, 2);
  });

  it("stands the two centred, with no label touching the person or the other label", () => {
    const labels = { person: 76, height: 104 };
    const pieces = [
      { width_cm: 230, depth_cm: 96, height_cm: 85 }, // a long sofa
      { width_cm: 30, depth_cm: 30, height_cm: 165 }, // a floor lamp
      { width_cm: 50, depth_cm: 4, height_cm: 170 }, // a standing mirror
      { width_cm: 45, depth_cm: 45, height_cm: 50 }, // a stool
      { width_cm: 120, depth_cm: 60, height_cm: 220 }, // a wardrobe
      { width_cm: 400, depth_cm: 180, height_cm: 75 }, // a corner sofa
    ];
    for (const frame of [358, 576]) {
      for (const size of pieces) {
        const at = placeFit(size, { width: frame, height: 214 }, labels);
        expect(at, `${size.width_cm} in ${frame}`).not.toBeNull();
        if (!at) continue;
        const personEnd = at.personStart + at.personWidth;
        const youStart = labelStart(at.personStart + at.personWidth / 2, labels.person, frame);
        const tallStart = labelStart(at.heightLineAt, labels.height, frame);
        expect(tallStart, `${size.width_cm} in ${frame}`).toBeGreaterThanOrEqual(Math.max(personEnd, youStart + labels.person) + 7.5);
        // Inside the frame, the height line included, and centred.
        expect(youStart).toBeGreaterThanOrEqual(FIT_LABEL_EDGE);
        expect(tallStart + labels.height).toBeLessThanOrEqual(frame - FIT_LABEL_EDGE);
        expect(at.personStart).toBeGreaterThanOrEqual(20);
        expect(at.heightLineAt + 6).toBeLessThanOrEqual(frame - 6);
        expect(at.personStart).toBeCloseTo(frame - (at.pieceStart + at.pieceWidth), 5);
        // Still one scale for both.
        expect(at.pieceHeight / at.personHeight).toBeCloseTo((size.height_cm ?? 0) / PERSON_CM, 2);
      }
    }
  });

  it("draws nothing without a height or a box", () => {
    expect(fitLayout({ width_cm: 230, depth_cm: 96, height_cm: null }, { width: 300, height: 200, gap: 20 })).toBeNull();
    expect(fitLayout({ width_cm: 230, depth_cm: 96, height_cm: 85 }, { width: 10, height: 200, gap: 20 })).toBeNull();
  });

  it("draws the picked size, else the product's own, else the first sized option", () => {
    const sized = product("sized", {
      options: [
        {
          name: "المقاس",
          option_type: "size",
          values: ["مقعدين", "3 مقاعد"],
          values_metadata: [
            { label: "مقعدين", size: { width_cm: 160, depth_cm: 90, height_cm: 82 } },
            { label: "3 مقاعد", size: { width_cm: 220, depth_cm: 90, height_cm: 82 } },
          ],
        },
      ],
    } as Partial<Product>);
    expect(shownSize(sized, { المقاس: "3 مقاعد" })?.size.width_cm).toBe(220);
    expect(shownSize(sized, undefined)).toEqual({ size: { width_cm: 160, depth_cm: 90, height_cm: 82 }, label: "مقعدين" });
    expect(shownSize(sofa, undefined)).toEqual({ size: sofa.dimensions, label: null });
    expect(shownSize(chair, undefined)).toBeNull();
  });

  it("renders nothing for a product without its size", () => {
    expect(renderSection(fit_preview, fit_preview.defaultProps, { product: chair })).toBe("");
    expect(renderSection(fit_preview, fit_preview.defaultProps, { product: sofa })).toContain("تجي ببيتك؟");
  });
});

describe("order timeline", () => {
  it("adds the making time as step two only when asked and only when real", () => {
    const ctx = ctxWith({ product: sofa });
    const plain = timelineSteps(order_timeline.defaultProps, ctx);
    expect(plain).toHaveLength(3);
    const lead = timelineSteps({ ...order_timeline.defaultProps, lead_step: true }, ctx);
    expect(lead).toHaveLength(4);
    expect(lead[1]?.title).toBe("تنصنع خلال 10 إلى 14 يوم");
    expect(timelineSteps({ ...order_timeline.defaultProps, lead_step: true }, ctxWith({ product: chair }))).toHaveLength(3);
  });

  it("promises nothing the platform does not do", () => {
    const words = JSON.stringify(order_timeline.defaultProps.steps);
    expect(words).not.toMatch(/ضمان|warranty|تركيب|assembl|ساعة|hour|خلال \d|within/i);
    // A check at the door is the merchant's own switch, never a default.
    expect(words).not.toMatch(/قبل ما تدفع|before you pay|تشوفه|see it|افتح|inspect/i);
  });

  it("gives a step's title and its words a line each, so both start on the reading side", () => {
    const html = renderSection(order_timeline, order_timeline.defaultProps);
    const lines = html.match(/<(?:b|span) data-i18n-field="steps\[\d\][^>]*>/g) ?? [];
    expect(lines).toHaveLength(6);
    for (const line of lines) expect(line).toMatch(/class="block[ "]/);
  });

  it("keeps the light block to the product page's column and the band to the content box", () => {
    const light = renderSection(order_timeline, { ...order_timeline.defaultProps, tone: "light" }, { product: sofa });
    expect(light).toContain("max-w-xl");
    const dark = renderSection(order_timeline, order_timeline.defaultProps);
    expect(dark).toContain("max-w-6xl");
    // Its words beside the steps on a wide screen, from the reading side.
    expect(dark).toContain("md:grid-cols-2");
    expect(dark).toContain("[direction:rtl]");
  });
});

describe("ask pill", () => {
  it("renders nothing without the store's WhatsApp number", () => {
    expect(renderSection(ask_pill, ask_pill.defaultProps)).toBe("");
    expect(renderSection(ask_pill, ask_pill.defaultProps, { tenant: withWhatsapp as never })).toContain("wa.me/");
  });

  it("puts its icon on the reading side in Arabic", () => {
    expect(renderSection(ask_pill, ask_pill.defaultProps, { tenant: withWhatsapp as never })).toContain("[direction:rtl]");
  });
});
