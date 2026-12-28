// @vitest-environment jsdom
// =====================================================================
// The tech looks (looks/t2) with an ordinary shop's own things
// =====================================================================
// One product in the shop, a category with a long name, names written in
// Latin letters, a phone standing next to a case: none of these is in the
// example shop a look is drawn with, and every one of them is in a real one.
// =====================================================================

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { CartItem, ResolvedProductAttribute } from "@scheniders/shared";
import type { SectionRenderContext } from "./_types";
import { drawInTestBrowser, examplesOf, show } from "./_every-section";
import { fixtureTenant } from "./_pdp-fixtures";
import announcement_bar from "./announcement_bar";
import { OrderBar } from "./checkout_form/order-bar.client";
import countdown_announcement from "./countdown_announcement";
import { wordWidth } from "./helpers/name-width";
import { StoreBaseProvider } from "./helpers/store-context";
import { freeEdges } from "./helpers/whole-photo";
import { OVER_HEADER_CSS } from "./looks/over-header";
import { t2Looks } from "./looks/t2";
import { WORKSHOP_ID } from "./looks/t2/ids";
import { t2Sections } from "./looks/t2/sections";
import shop_promises from "./looks/t2/shop_promises";
import { ENAMEL_CSS, ENAMEL_PARTS, KITCHEN, ROOM } from "./looks/t2/enamel/css";
import { T2Icon } from "./looks/t2/icons";
import { fillsBox, longLine, oneSize, wholeWords } from "./looks/t2/kit";
import car_picker from "./looks/t2/livery/car_picker";
import { LIVERY_CSS, LIVERY_PARTS, ROAD } from "./looks/t2/livery/css";
import route_list from "./looks/t2/livery/route_list";
import { DESK, NIGHT_CSS, NIGHT_PARTS } from "./looks/t2/nightdesk/css";
import setup_builder from "./looks/t2/nightdesk/setup_builder";
import { BOLD_AT_MOST, CUT_OUT } from "./looks/t2/page-skin";
import { VOLT_CSS, VOLT_PARTS } from "./looks/t2/volt/css";
import device_stage from "./looks/t2/volt/device_stage";
import spec_compare from "./looks/t2/volt/spec_compare";
import { TOOL_WALL, WORKSHOP_CSS, WORKSHOP_PARTS } from "./looks/t2/workshop/css";
import job_picker from "./looks/t2/workshop/job_picker";
import product_grid from "./product_grid";
import site_footer from "./site_footer";
import site_header from "./site_header";
import type { Category, Product } from "./types";

drawInTestBrowser();

const ids = Object.keys(t2Looks.grids ?? {});

const amount = (key: string, value: number): ResolvedProductAttribute =>
  ({ kind: "range", value, def: { id: key, key, name_i18n: { ar: key }, unit_i18n: { ar: "واط" }, range_min: 0, range_max: 9999 } }) as unknown as ResolvedProductAttribute;

const product = (id: string, attributes: ResolvedProductAttribute[] = []): Product =>
  ({ id, slug: id, name: id, price: 25_000, image_url: `https://x.example/${id}.jpg`, stock_quantity: 5, reserved_quantity: 0, category_id: "long", attributes }) as unknown as Product;

const LONG: Category = { id: "long", name: "إكسسوارات", slug: "accessories", image_url: null };

const shop = (over: Partial<SectionRenderContext> = {}, locale: "ar" | "en" = "ar") =>
  ({
    tenant: fixtureTenant,
    products: [product("one")],
    categories: [LONG],
    category_product_ids: { long: ["one"] },
    runtime: { page_id: "home", breakpoint: "mobile", locale, audience_segments: [], ab_test_arms: {}, now: new Date("2026-12-25T00:00:00Z") },
    ...over,
  }) as unknown as SectionRenderContext;

const draw = (node: React.ReactElement) => render(createElement(StoreBaseProvider, { base: "" }, node)).container;

const grid = (look_id: string, ctx: SectionRenderContext, props: Record<string, unknown> = {}) =>
  draw(createElement(product_grid.render, { props: product_grid.schema.parse({ ...product_grid.defaultProps, look_id, ...props }), ctx }));

const openings = t2Sections.filter((s) => s.category === "hero").map((s) => [s.type, s] as const);
type Opening = (typeof openings)[number][1];
/** An opening as the server sends it, with its own CSS. */
const opened = (section: Opening, props: Record<string, unknown> = {}): string =>
  renderToStaticMarkup(
    createElement(StoreBaseProvider, { base: "" }, createElement(section.render, { props: section.schema.parse({ ...(section.defaultProps as object), ...props }), ctx: shop() })),
  );

// A shop that signs up without a trade starts with these, and files what it
// sells under them until it makes its own.
describe("a shop whose categories say when, not what", () => {
  const kind = (id: string, name: string): Category => ({ id, name, slug: id, image_url: null });
  const shelves = [kind("new", "وصل جديد"), kind("offers", "عروض"), kind("gifts", "هدايا")];
  const goods = ["lamp", "rack", "cable", "box"].map((id) => ({ ...product(id), category_id: null }));
  const filed = (categories: Category[], category_product_ids: Record<string, string[]>) => shop({ products: goods, categories, category_product_ids });
  const drawn = (section: typeof setup_builder | typeof job_picker, ctx: SectionRenderContext) =>
    draw(createElement(section.render as typeof setup_builder.render, { props: section.schema.parse({ ...section.defaultProps, items: [] }) as never, ctx }));
  const parts = (el: HTMLElement) => [...el.querySelectorAll(".nd-says")].map((words) => [...words.children].map((line) => line.textContent));

  it("builds a desk of its products, each named once", () => {
    const el = drawn(setup_builder, filed(shelves, { new: ["lamp", "rack"], offers: ["cable"], gifts: ["box"] }));
    expect(parts(el)).toEqual(goods.map((g) => [g.name, "25,000"]));
    expect(el.textContent).not.toMatch(/وصل جديد|عروض|هدايا/);
  });

  it("puts its own kinds first, and what is under none of them after", () => {
    const el = drawn(setup_builder, filed([...shelves, kind("lamps", "لمبات")], { offers: ["lamp", "box"], lamps: ["lamp"], new: ["rack"] }));
    expect(parts(el)).toEqual([["لمبات", "lamp", "25,000"], ["rack", "25,000"], ["cable", "25,000"], ["box", "25,000"]]);
  });

  it("counts a product filed under two kinds once, under the smaller", () => {
    const el = drawn(setup_builder, filed([kind("gaming", "كيمنك"), kind("lamps", "لمبات")], { gaming: ["lamp", "rack", "cable", "box"], lamps: ["lamp"] }));
    expect(parts(el)).toEqual([["كيمنك", "rack", "25,000"], ["لمبات", "lamp", "25,000"]]);
  });

  it("asks for no job until two categories are one", () => {
    const jobs = (el: HTMLElement) => [...el.querySelectorAll("button[aria-pressed],[role=tab]")].map((b) => b.textContent);
    expect(drawn(job_picker, filed([...shelves, kind("cutting", "قص")], { new: ["lamp"], offers: ["rack"], cutting: ["cable"] })).innerHTML).toBe("");
    const two = drawn(job_picker, filed([...shelves, kind("cutting", "قص"), kind("drills", "دريلات")], { new: ["lamp"], cutting: ["cable"], drills: ["rack"] }));
    expect(jobs(two)).toEqual(["1قص", "1دريلات"]);
  });
});

describe("a shop with one product", () => {
  it.each(ids)("%s shows it on a computer too", (id) => {
    const card = grid(id, shop()).querySelector("article");
    if (!card) throw new Error("no card");
    // Photo and words both float, and no tiles beside it to lend it their height.
    const floats = [...card.children].every((part) => part.tagName === "STYLE" || /(^| )absolute( |$)/.test(part.className));
    const heightless = floats && card.className.includes("lg:aspect-auto") && !card.className.includes("lg:min-h-[");
    expect(heightless).toBe(false);
  });
});

describe("a category with one product", () => {
  const page = (id: string, products: Product[]) => {
    const category_product_ids = { long: products.map((p) => p.id) };
    return grid(id, shop({ category: LONG, products, category_product_ids }), { enable_filters: true, catalog_page_size: 12 });
  };
  it.each(ids)("%s offers it in no other order", (id) => {
    const orders = [[product("one")], [product("one"), product("two")]].map((products) => page(id, products).querySelectorAll("[data-catalog-sort]").length);
    expect(orders).toEqual([0, 1]);
  });
});

describe("a long category name", () => {
  it("is set as large as its longest word allows", () => {
    const { fontSize } = wholeWords("قطع وإكسسوارات", "60px");
    // By the word's width in the shop's own title face.
    expect(fontSize).toMatch(/^min\(60px,calc\(100cqw\/\(\d+\.\d+\*max\(1\.2,var\(--bk-display-wide,1\.2\)\)\)\)\)$/);
    // The longest word decides, whatever stands beside it.
    expect(wholeWords("وإكسسوارات", "60px").fontSize).toBe(fontSize);
  });

  it.each(ids)("%s keeps it whole at the top of the category's page", (id) => {
    const Head = t2Looks.grids?.[id]?.CategoryHead;
    if (!Head) throw new Error("no category head");
    const title = draw(createElement(Head, { ctx: shop({ category: LONG }), count: 1 })).querySelector("h1");
    expect(title?.textContent).toBe("إكسسوارات");
    // Sized by its box (wholeWords), or small enough for any phone.
    if (!title?.closest(".\\[container-type\\:inline-size\\]")) expect(title?.className).toMatch(/clamp\((3|4)\dpx|text-\[(3|4)\dpx\]/);
  });

  it.each([
    ["t2_livery", "its sign", ".bg-bk-primary"],
    ["t2_workshop", "it", "h1"],
  ])("%s starts %s on the page's line on a phone", (id, _, first) => {
    const Head = t2Looks.grids?.[id]?.CategoryHead;
    if (!Head) throw new Error("no category head");
    const page = draw(createElement(Head, { ctx: shop({ category: LONG }), count: 1 }));
    const start = page.querySelector<HTMLElement>("h1")?.closest<HTMLElement>(first);
    expect(start).toBeTruthy();
    // The shelf's box already keeps the page's sides: a head that takes them again must first run out over them.
    let steps = 0;
    for (let el = start === page.querySelector("h1") ? start : start?.parentElement; el && el !== page; el = el.parentElement) {
      for (const [, out, by] of el.className.matchAll(/(?:^| )(-m|p)[xs]-(\d+)(?= |$)/g)) steps += out === "p" ? Number(by) : -Number(by);
    }
    expect(steps).toBe(0);
  });

  it.each(ids)("%s never opens it on a photo that stands right under it", (id) => {
    const Head = t2Looks.grids?.[id]?.CategoryHead;
    if (!Head) throw new Error("no category head");
    // Two phones of one kind have the same photo.
    const twin = { ...product("p4"), image_url: product("p0").image_url };
    const many = [0, 1, 2, 3].map((n) => product(`p${n}`));
    // Volt's name stands over its wallpaper, which is no product's photo.
    const photos = (products: Product[], category: Partial<Category> = {}) =>
      [...draw(createElement(Head, { ctx: shop({ category: { ...LONG, ...category }, products }), count: products.length })).querySelectorAll('img:not([src*="wallpaper"])')].map((img) => img.getAttribute("src"));
    expect(photos(many.slice(0, 1))).toEqual([]);
    expect(photos([...many, twin])).toEqual([]);
    for (const src of photos([...many, twin, product("p5")])) expect(src).toContain("p5.jpg");
  });

  it("stands in the sky of Volt's wallpaper, on the side it is read from", () => {
    const Head = t2Looks.grids?.t2_volt?.CategoryHead;
    if (!Head) throw new Error("no category head");
    const sky = (locale: string) => {
      const ctx = shop({ category: { ...LONG, description: "كل شي لجهازك" } });
      const page = draw(createElement(Head, { ctx: { ...ctx, runtime: { ...ctx.runtime, locale } } as SectionRenderContext, count: 1 }));
      return page.querySelector("h1")?.closest<HTMLElement>(".vt-sky");
    };
    expect(sky("ar")?.querySelector("img")?.getAttribute("src")).toContain("wallpaper-wide.webp");
    expect(sky("ar")?.textContent).toBe("إكسسواراتكل شي لجهازك");
    // The crest falls to the right: for words that start on the left it is turned round.
    expect(["ar", "ku", "en"].map((locale) => sky(locale)?.dataset.side)).toEqual([undefined, undefined, "left"]);
  });

  it("stands on Livery's road sign, whose arrow points down to the products", () => {
    const Head = t2Looks.grids?.t2_livery?.CategoryHead;
    if (!Head) throw new Error("no category head");
    const head = (category: Category) => draw(createElement(Head, { ctx: shop({ category }), count: 1 }));
    const page = head({ ...LONG, description: "كل شي لسيارتك" });
    const sign = page.querySelector("h1")?.closest<HTMLElement>(".bg-bk-primary");
    expect(sign?.querySelector("svg path")?.getAttribute("d")).toBe(renderToStaticMarkup(<T2Icon name="down" />).match(/ d="([^"]+)"/)?.[1]);
    // The merchant's own line stands under the sign, not on it.
    expect(sign?.textContent).toBe("إكسسوارات");
    expect(page.textContent).toBe("إكسسواراتكل شي لسيارتك");
    expect(head(LONG).querySelector("p")).toBeNull();
  });

  it("is never broken in the middle on the road sign", () => {
    const cables: Category = { id: "cables", name: "كيبلات", slug: "cables", image_url: null };
    const sign = draw(createElement(route_list.render, { props: route_list.defaultProps, ctx: shop({ categories: [LONG, cables], category_product_ids: { long: ["one"], cables: ["one"] } }) }));
    expect(sign.textContent).toContain("إكسسوارات");
    expect(sign.innerHTML).not.toContain("overflow-wrap:anywhere");
  });

  it("says how large all the names on the road sign are", () => {
    const names = ["الأكثر مبيعاً", "عروض", "أساسيات"];
    const sizes = names.map((name) => oneSize(names, name, "60px", 26).fontSize);
    // The same for every name, down to 26 px; then a name takes a second line, and only its longest word has to fit.
    const shared = sizes.map((size) => /^min\((max\(26px,min\(60px,calc\(100cqw\/.+?\)\)\)\)\)),calc/.exec(size)?.[1]);
    expect(shared[0]).toBeTruthy();
    expect(new Set(shared).size).toBe(1);
    expect(sizes[0]).toContain(wholeWords(names[0], "60px").fontSize.slice("min(60px,".length));
  });
});

describe("the shop's own name", () => {
  const NAME = "شركة النهرين لبيع قطع غيار السيارات والإكسسوارات";
  const named = { ...shop(), tenant: { ...fixtureTenant, business_name: NAME } } as SectionRenderContext;
  const places = [
    ...Object.entries(t2Looks.headers ?? {}).map(([id, Header]) => [`${id}, header`, () => draw(<Header props={site_header.defaultProps} ctx={named} categories={[]} />)] as const),
    ...Object.entries(t2Looks.footers ?? {}).map(([id, Footer]) => [`${id}, footer`, () => draw(<Footer props={site_footer.defaultProps} ctx={named} />)] as const),
  ];
  it.each(places)("%s: is sized to its room, never cut or broken inside a word", async (_, drawn) => {
    const page = drawn();
    const names = await waitFor(() => {
      const found = [...page.querySelectorAll<HTMLElement>("[translate=no]")].filter((e) => e.textContent === NAME);
      expect(found.length).toBeGreaterThan(0);
      return found;
    });
    for (const name of names) {
      expect(name.className).not.toMatch(/truncate|break-words|break-all|whitespace-nowrap/);
      // On three lines it is about a third as wide as on one.
      expect(Number(name.style.getPropertyValue("--l3"))).toBeLessThan(Number(name.style.getPropertyValue("--l1")) / 2);
    }
  });
});

describe("Workshop's tape measure", () => {
  const Header = t2Looks.headers?.[WORKSHOP_ID];
  if (!Header) throw new Error("no header");

  it.each([["ar", "270deg"], ["en", "90deg"]] as const)("is measured from the side a page in %s is read from, each number at its own mark", (locale, to) => {
    const tape = draw(<Header props={site_header.defaultProps} ctx={shop({}, locale)} categories={[]} />).querySelector(".ws-tape");
    expect(tape?.className).toContain(`[--to:${to}]`);
    const tens = [...(tape?.querySelectorAll("span:not(.ws-lip)") ?? [])];
    expect(tens.map((ten) => ten.textContent)).toEqual(tens.map((_, i) => String((i + 1) * 10)));
    // A number ends its ten, and the drawing has a long mark at that end.
    expect(tens.every((ten) => ten.matches(".w-\\[100px\\].justify-end"))).toBe(true);
    expect(tape?.className).toContain(`w-[${tens.length * 100}px]`);
    expect(WORKSHOP_PARTS).toContain("repeating-linear-gradient(var(--to),transparent 0 98.4px,currentColor 98.4px 100px)");
  });

  it("carries the shop's promises too, ten marks to each", () => {
    const label = (ar: string) => ({ label_i18n: { ar }, icon: "cash" as const });
    const props = shop_promises.schema.parse({ style: "cells", promises: [label("الدفع عند الاستلام"), label(" "), label("توصيل لكل المحافظات")] });
    const tens = [...draw(createElement(shop_promises.render, { props, ctx: shop() })).querySelectorAll(".pr-tape>.pr-ten")];
    expect(tens.map((ten) => ten.textContent)).toEqual(["10الدفع عند الاستلام", "20توصيل لكل المحافظات"]);
    // The number is part of the drawing, not of what is read out.
    expect(tens.every((ten) => ten.querySelector("b")?.getAttribute("aria-hidden") === "true")).toBe(true);
  });

  it("hangs them as signs with their drawings on one line, and gives a sign without one the whole height for its words", () => {
    const props = shop_promises.schema.parse({
      style: "sign",
      promises: [{ label_i18n: { ar: "الدفع عند الاستلام" }, icon: "cash" }, { label_i18n: { ar: "توصيل لكل المحافظات" } }],
    });
    const signs = [...draw(createElement(shop_promises.render, { props, ctx: shop() })).querySelectorAll("li")];
    expect(signs.map((sign) => sign.matches(".row-span-2.grid-rows-subgrid"))).toEqual([true, true]);
    expect(signs.map((sign) => sign.querySelector("span:last-child")?.matches(".row-span-full"))).toEqual([false, true]);
  });

  // Words as wide as they like ran over those of the next promise on a small computer.
  it.each(["band", "sign"] as const)("gives the words the room beside their drawing on every screen: %s", (style) => {
    const props = shop_promises.schema.parse({ style, promises: [{ label_i18n: { ar: "تدفع لما تستلم" }, icon: "cash" }, { label_i18n: { ar: "نوصل لكل المحافظات" }, icon: "map" }] });
    const words = [...draw(createElement(shop_promises.render, { props, ctx: shop() })).querySelectorAll("li [data-i18n-field]")];
    expect(words).toHaveLength(2);
    expect(words.some((w) => w.className.includes("flex-none"))).toBe(false);
  });
});

describe("Workshop's large tool", () => {
  // It hangs past the edge of its place, turned on its pins: by a share of its size it made a phone's page wider than the phone.
  it("goes past the edge by a few points and no more", () => {
    const past = [...WORKSHOP_PARTS.matchAll(/margin-inline-start:([^;}]*%[^;}]*)/g)].map(([, by]) => by);
    expect(past.length).toBeGreaterThan(0);
    for (const by of past) expect(by).toMatch(/^max\(-\d+%,-8px\)$/);
  });
});

describe("an example photo taken in the dark", () => {
  const tiles = (image_url: string) => [...grid("t2_nightdesk", shop({ products: [{ ...product("one"), image_url }, { ...product("two"), image_url }] })).querySelectorAll(".nd-wall>*")];
  it("stands in the dark in a shop with a light page too; a shop's own photo stands on the page", () => {
    expect(tiles("/example-products/looks/t2_nightdesk/chair.webp").every((tile) => tile.matches(".nd-night"))).toBe(true);
    expect(tiles("https://x.example/chair.jpg").some((tile) => tile.matches(".nd-night"))).toBe(false);
  });

  it("needs no dimming in the cart; a shop's own white photo there does", () => {
    const own = "https://x.example/chair.jpg";
    const cart = document.createElement("div");
    cart.innerHTML = `<div data-section-type="cart_line_items"><img src="${own}"><img src="/example-products/looks/t2_nightdesk/chair.webp"></div>`;
    const dimmed = [...NIGHT_CSS.matchAll(/\{([^{}]+)\{-webkit-mask-image:radial/g)].flatMap(([, box]) => [...cart.querySelectorAll(String(box))]);
    expect(dimmed.map((photo) => photo.getAttribute("src"))).toEqual([own]);
  });
});

describe("a header over a page that scrolls", () => {
  const inside = shop({ runtime: { ...shop().runtime, page_id: "products" } });
  it.each(Object.entries(t2Looks.headers ?? {}))("%s: no word of the page shows through its ground", (_, Header) => {
    const bar = draw(<Header props={site_header.defaultProps} ctx={inside} categories={[]} />).querySelector("header");
    const grounds = [bar, ...(bar?.children ?? [])].flatMap((part) => part?.getAttribute("class")?.match(/(?<=^| )bg-\S+/g) ?? []);
    expect(grounds.filter((ground) => ground.includes("/") || ground === "bg-transparent")).toEqual([]);
  });
});

describe("an opening line", () => {
  /** Its part of the full size in the look's own title face. */
  const size = (line: string, name: "--k" | "--k-lg") => Number(/^calc\(([\d.]+)\*/.exec((longLine(line, 14, 3.7, 4.2) as Record<string, string>)[name])?.[1]);

  it.each(["إكسسوارات سيارتك", "المستلزمات", "ئێکسسواراتی ئۆتۆمبێل", "Accessories"])("keeps its longest word inside its box: %s", (line) => {
    const word = Math.max(...line.split(" ").map(wordWidth));
    expect(size(line, "--k") * word).toBeLessThan(3.7);
    expect(size(line, "--k-lg") * word).toBeLessThan(4.2);
  });

  it("stands at its full size while it fits", () => {
    expect([size("شنو سيارتك؟", "--k"), size("شنو سيارتك؟", "--k-lg")]).toEqual([1, 1]);
  });

  it("is smaller in a title face that stands wider than the look's own", () => {
    expect((longLine("شنو سيارتك؟", 14, 3.7, 4.2) as Record<string, string>)["--k"]).toContain("min(1,var(--t2-own,var(--bk-display-wide,1))/var(--bk-display-wide,1))");
  });

  it("moves out to the page's line by the gap its letters leave before them, and never past it", () => {
    const out = (line: string) => Number.parseFloat((fillsBox(line, "ar") as Record<string, string>)["--out"] ?? "");
    expect(out("أجهزة البيت")).toBe(-0.06);
    // One of its words may begin the next line, and has less of a gap, or none.
    expect(out("الجديد وصل")).toBe(-0.03);
    expect(Math.abs(out("كل عدّة ومكانها"))).toBe(0);
    expect(Math.abs(out("Every tool in its place"))).toBe(0);
  });

  it.each(openings)("%s sets its own size by it, with the look's own scene and without it", (_, section) => {
    const line = "وللمستخدمين";
    for (const show_scene of [true, false]) {
      const html = opened(section, { show_scene, headline_i18n: { ar: line, en: line } });
      const [, title = ""] = new RegExp(`<h[12]([^>]*)>${line}<`).exec(html) ?? [];
      // It fills the wall it stands on (FILLS_BOX), or shrinks by its longest word, on a phone and on a computer.
      const fills = /--l1:/.test(title);
      if (fills) {
        expect(Number(/--l1:([\d.]+)/.exec(title)?.[1])).toBeGreaterThanOrEqual(wordWidth(line) * 0.89);
        expect(html).toContain("var(--tw)/(var(--l1)*var(--bk-display-wide,1.15))");
      }
      if (!fills || title.includes("var(--k)")) expect(title).toMatch(/--k:calc\(0\.\d+\*/);
      if (!fills) expect(title).toMatch(/var\(--k\).* lg:text-\[length:[^ ]*var\(--k-lg\)/);
    }
  });
});

describe("an opening's place on the page", () => {
  /** The page as the store boxes it: the header, then a <main> with a box round every section. */
  const marginOver = (section: Opening, sectionsAbove: number): number => {
    const box = (key: number, inside: React.ReactNode) => createElement("div", { key }, createElement("div", null, inside));
    const page = draw(
      createElement(
        "div",
        null,
        createElement("div", { "data-section-type": "site_header" }),
        createElement(
          "main",
          null,
          ...Array.from({ length: sectionsAbove }, (_, i) => box(i, "above")),
          box(9, createElement(section.render, { props: section.schema.parse(section.defaultProps), ctx: shop() })),
        ),
      ),
    );
    const opening = page.querySelector("main section");
    if (!opening) throw new Error("no opening");
    expect(opening.className).not.toMatch(/(^| |:)-mt-/);
    return Number.parseFloat(getComputedStyle(opening).marginTop) || 0;
  };

  it.each(openings)("%s never lies over the section above it", (_, section) => {
    expect(marginOver(section, 1)).toBe(0);
  });

  it("goes on behind the header of Night desk and Livery, right under it", () => {
    expect(openings.filter(([, section]) => marginOver(section, 0) < 0).map(([type]) => type).sort()).toEqual(["car_picker", "scene_hero"]);
  });
});

describe("the weight of the words", () => {
  // The cart and the order set their titles in the heaviest letters a font has.
  it.each(Object.entries({ Volt: VOLT_CSS, "Night desk": NIGHT_CSS, Enamel: ENAMEL_CSS, Livery: LIVERY_CSS, Workshop: WORKSHOP_CSS }))("%s sets the shared parts as heavy as its own titles, and loads no file for them alone", (look, css) => {
    const black = ["Livery", "Workshop"].includes(look);
    expect(css.includes(BOLD_AT_MOST)).toBe(!black);
    const folder = path.resolve(__dirname, "looks/t2", { Volt: "volt", "Night desk": "nightdesk", Enamel: "enamel", Livery: "livery", Workshop: "workshop" }[look] ?? "");
    const own = readdirSync(folder).filter((file) => /\.tsx?$/.test(file) && !file.includes(".test."));
    expect(own.some((file) => /font-black|font-weight:\s*900/.test(readFileSync(path.join(folder, file), "utf8")))).toBe(black);
  });
});

describe("what a shop has over its header", () => {
  it.each(openings)("%s gives it room out of its own height, so its button stays on the first screen", (_, section) => {
    for (const show_scene of [true, false]) expect(opened(section, { show_scene })).toContain("var(--t2-over,0px)");
  });

  it.each(Object.entries({ Volt: VOLT_CSS, "Night desk": NIGHT_CSS, Enamel: ENAMEL_CSS, Livery: LIVERY_CSS, Workshop: WORKSHOP_CSS }))("%s measures the line, the clock and the strip over a preview shop", (_, css) => {
    expect(css).toContain(OVER_HEADER_CSS);
    expect(css).toContain("--t2-over:calc(var(--line-over,0px) + var(--strip-over,0px))");
  });

  // The looks set the shop's own line and its clock from outside, by these parts (LINE_CSS in page-skin.ts).
  it("finds the parts of the shop's own line where it looks for them", () => {
    const line = (count: number) => {
      const messages_i18n = Array.from({ length: count }, (_, i) => ({ ar: `خبر ${i + 1}` }));
      const props = announcement_bar.schema.parse({ ...announcement_bar.defaultProps, messages_i18n });
      return draw(createElement(announcement_bar.render, { props, ctx: shop() })).querySelector('[role="region"]>.animate-marquee');
    };
    expect(line(2)?.children).toHaveLength(2);
    expect(line(2)?.querySelectorAll(":scope>span:first-child>span>.font-label+[aria-hidden]")).toHaveLength(2);
    expect(line(2)?.querySelector(":scope>span>span:nth-child(3)")).toBeNull();
    expect(line(3)?.querySelector(":scope>span>span:nth-child(3)")).not.toBeNull();
  });

  it("finds the words of a line with a clock in front of the clock", async () => {
    const props = countdown_announcement.schema.parse({ ...countdown_announcement.defaultProps, label_i18n: { ar: "ينتهي العرض" }, show_flame: false, mode: "fixed_end", ends_at: "2099-01-01T00:00:00Z" });
    const [words, clock] = (await show(countdown_announcement, props, shop())).querySelector('[role="region"]>div')?.children ?? [];
    expect(words?.textContent).toBe("ينتهي العرض");
    expect(clock?.getAttribute("aria-live")).toBe("off");
  });
});

// On the narrowest phones the looks leave its photos out (page-skin.ts), so that the price and the button stand on a line each.
describe("the order bar at the foot of the checkout", () => {
  it("begins with its photos, then the price, then the button", () => {
    const none = { current: null };
    const item = { product_id: "p", name: "سماعة", price: 25_000, base_price: 25_000, quantity: 1, image_url: null } as unknown as CartItem;
    const bar = draw(
      createElement(OrderBar, { formId: "f", formRef: none, ownButtonRef: none, items: [item], total: 25_000, delivery: "included", deliveryTime: "none", label: "أكّد الطلب", press: null, soft: false, locale: "ar" }),
    );
    const parts = [...(bar.querySelector("[data-order-bar]>:last-child")?.children ?? [])];
    expect(parts.map((part) => [part.tagName, part.getAttribute("aria-hidden")])).toEqual([["SPAN", "true"], ["SPAN", null], ["BUTTON", null]]);
    expect(VOLT_CSS).toContain("[data-order-bar]>:last-child>:first-child{display:none}");
  });
});

describe("a shop's own opening photo, dark or busy anywhere", () => {
  const night = "https://x.example/night.jpg";

  it("has the line in a tile above it in Volt, and never cuts the price or the button", () => {
    const props = device_stage.schema.parse({ ...device_stage.defaultProps, headline_i18n: { ar: "افتتاحية" }, image_url: night });
    const slide = draw(createElement(device_stage.render, { props, ctx: shop() })).querySelector("article");
    const row = (inside: string) => [...(slide?.children ?? [])].find((part) => part.querySelector(inside))?.className.match(/(?:^| )row-start-\d/g);
    expect(row(`img[src*="${encodeURIComponent(night)}"],img[src="${night}"]`)).toEqual([" row-start-2"]);
    expect(row("h2")).toEqual([" row-start-1"]);
    expect(slide?.className).toMatch(/(^| )min-h-\[.* lg:min-h-\[/);
    expect(slide?.className).not.toMatch(/(^| |:)h-\[/);
  });

  it("fills its tile in Volt on a phone of any height, upright or square: the line's tile takes what it cannot", () => {
    const props = device_stage.schema.parse({ ...device_stage.defaultProps, image_url: night });
    const room = draw(createElement(device_stage.render, { props, ctx: shop() })).querySelector("article .vt-room");
    const tallest = Number(/max-h-\[calc\(\(100vw_-_16px\)\/([.\d]+)\)\]/.exec(room?.className ?? "")?.[1]);
    const crop = Number(/--photo-crop,([\d.]+)/.exec(room?.querySelector("img")?.getAttribute("style") ?? "")?.[1]);
    for (const photo of [3 / 4, 1]) expect(freeEdges(photo, tallest, crop)).toBeNull();
    expect(room?.nextElementSibling?.className).toMatch(/max-lg:flex-1/);
  });

  it.each(["شنو سيارتك؟", ""])("has the look's sky over it behind the header and the line in Livery: %s", (line) => {
    const props = car_picker.schema.parse({ ...car_picker.defaultProps, headline_i18n: { ar: line }, image_url: night });
    const sky = draw(createElement(car_picker.render, { props, ctx: shop() })).querySelector(".lv-sky");
    expect(sky?.textContent).toBe(line);
    expect(LIVERY_PARTS).toContain(".lv-sky::before{");
  });
});

describe("an entrance", () => {
  // Held at its end, it would go on overriding the element's own style: a sold
  // out photo would never fade, and none would move under the pointer.
  it.each(Object.entries({ Volt: VOLT_PARTS, "Night desk": NIGHT_PARTS + DESK, Enamel: ENAMEL_PARTS + KITCHEN + ROOM, Livery: LIVERY_PARTS + ROAD, Workshop: WORKSHOP_PARTS + TOOL_WALL }))("%s ends in the element's own style", (_, css) => {
    expect(css).toContain("@keyframes");
    expect(css.match(/(?:to|100%)\{[^}]*(?:transform:none|opacity:1)[^}]*\}/g)).toBeNull();
  });
});

describe("an example photo on the product page", () => {
  it.each(Object.entries({ Volt: VOLT_CSS, Enamel: ENAMEL_CSS, Livery: LIVERY_CSS, Workshop: WORKSHOP_CSS }))("%s: is cut out, so it stands on the stage without being blended into it", (_, css) => {
    expect(css).not.toMatch(/img[^{}]*\{[^}]*mix-blend-mode/);
  });

  it("fills the stage from edge to edge in Night desk, whose photos have a room of their own", () => {
    const photo = (look: string) => {
      const img = document.createElement("img");
      img.setAttribute("src", `/_next/image?url=${encodeURIComponent(`/example-products/looks/${look}/a.webp`)}&w=828`);
      return img.matches(CUT_OUT);
    };
    expect(["t2_volt", "t2_enamel", "t2_livery", "t2_workshop"].filter((look) => !photo(look))).toEqual([]);
    expect(photo("t2_nightdesk")).toBe(false);
  });
});

describe("the page's own side", () => {
  /** Every line of the section stands under a part that says its side. */
  const loose = (root: Element) =>
    [...root.querySelectorAll("p,h1,h2,h3,li,dt,dd")].filter((line) => {
      if (!line.textContent?.trim() || line.closest(".sr-only")) return false;
      return !line.closest("[class*='[direction:rtl]'][class*='text-right'],[class*='text-center'],[class*='[direction:rtl]'] [class*='text-right']");
    });

  it.each(t2Sections.map((s) => [s.type, s] as const))("%s keeps a Latin name on the right of an Arabic page", async (_, section) => {
    const [example] = examplesOf(section);
    const page = await show(section, example?.props);
    expect(page.textContent?.trim()).toBeTruthy();
    expect(loose(page).map((l) => l.outerHTML.slice(0, 160))).toEqual([]);
  });
});

describe("comparing two products", () => {
  const PHONES: Category = { id: "phones", name: "موبايلات", slug: "phones", image_url: null };
  const OFFERS: Category = { id: "offers", name: "عروض", slug: "offers", image_url: null };
  const compare = (products: Product[], over: Partial<SectionRenderContext> = {}, product_ids: string[] = []) =>
    [...draw(createElement(spec_compare.render, { props: { ...spec_compare.defaultProps, product_ids }, ctx: shop({ products, categories: [LONG, PHONES, OFFERS], ...over }) })).querySelectorAll("a[href^='/products/']")].map((a) =>
      a.getAttribute("href")?.replace("/products/", ""),
    );
  const cable = product("cable", [amount("length", 2)]);
  const saw = product("saw", [amount("power", 900), amount("speed", 3000), amount("weight", 3)]);
  const drill = product("drill", [amount("power", 750), amount("speed", 2800), amount("weight", 2)]);
  const lamp = product("lamp", [amount("power", 12)]);

  it("opens on the two that have the most to say about each other, not on the newest", () => {
    expect(compare([cable, lamp, saw, drill])).toEqual(["saw", "drill"]);
  });

  it("puts the page's own product first", () => {
    expect(compare([cable, saw, drill], { product: drill })).toEqual(["drill", "saw"]);
  });

  it("stays away when no two belong together, unless the merchant picked them", () => {
    expect(compare([cable, lamp, saw])).toEqual([]);
    expect(compare([cable, saw, drill], { product: cable })).toEqual([]);
    expect(compare([cable, lamp, saw], {}, ["cable", "saw"])).toEqual(["cable", "saw"]);
  });

  const of = (id: string, category_id: string, facts: Record<string, number>) => ({ ...product(id, Object.entries(facts).map(([f, n]) => amount(f, n))), category_id });
  const phone = of("phone", "phones", { screen: 6.7, storage: 256, battery: 5000 });
  const tablet = of("tablet", "long", { screen: 11, storage: 128, battery: 8000 });
  const older = of("older", "phones", { screen: 6.1, battery: 4000 });

  it("compares two of one category, however much another product says", () => {
    expect(compare([phone, tablet, older])).toEqual(["phone", "older"]);
    expect(compare([phone, tablet])).toEqual([]);
    expect(compare([phone, tablet], { product: phone })).toEqual([]);
    expect(compare([phone, tablet], {}, ["phone", "tablet"])).toEqual(["phone", "tablet"]);
  });

  it("a category that only says when or why makes no two alike, nor do numbers worlds apart", () => {
    expect(compare([{ ...phone, category_id: "offers" }, { ...older, category_id: "offers" }])).toEqual([]);
    const watch = of("watch", "long", { screen: 1.4, battery: 300 });
    expect(compare([watch, tablet])).toEqual([]);
  });

  const now = () => [...document.querySelectorAll("#compare a[href^='/products/']")].map((a) => a.getAttribute("href")?.replace("/products/", ""));
  const swaps = () => screen.queryAllByRole("button", { name: /^التالي/ });
  const kinds = () => [...document.querySelectorAll("#compare button[aria-pressed]")].map((k) => k.textContent);

  it("changes a side to another of the same kind, and to anything the merchant chose", () => {
    const small = of("small", "phones", { screen: 5.8, battery: 3500 });
    const cable2 = of("cable", "long", { length: 2, screen: 1 });
    const turn = () => fireEvent.click(swaps()[1] as HTMLElement);
    compare([phone, older, cable2, tablet, small]);
    const seen = [now()];
    turn();
    seen.push(now());
    turn();
    seen.push(now());
    // Never the tablet, however much it says about the same things.
    expect(seen).toEqual([["phone", "older"], ["phone", "small"], ["phone", "older"]]);
    cleanup();
    compare([phone, older, cable2, tablet], {}, ["phone", "older", "cable"]);
    turn();
    expect(now()).toEqual(["phone", "cable"]);
    cleanup();
    // Nothing else to change to: no button.
    compare([phone, older, cable2]);
    expect(swaps()).toEqual([]);
  });

  it("keeps the page's own product where it is and changes only the other", () => {
    const small = of("small", "phones", { screen: 5.8, battery: 3500 });
    compare([older, small, tablet], { product: phone });
    expect(now()).toEqual(["phone", "older"]);
    expect(swaps()).toHaveLength(1);
    fireEvent.click(swaps()[0] as HTMLElement);
    expect(now()).toEqual(["phone", "small"]);
  });

  it("a shop with several kinds to compare has them in a row, each opening on its closest two", () => {
    Element.prototype.scrollIntoView = vi.fn();
    compare([phone, lamp, saw, older, drill]);
    expect(kinds()).toEqual([LONG.name, "موبايلات"]);
    expect(now()).toEqual(["saw", "drill"]);
    fireEvent.click(screen.getByRole("button", { name: "موبايلات" }));
    expect(now()).toEqual(["phone", "older"]);
    expect(screen.getByRole("button", { pressed: true }).textContent).toBe("موبايلات");
    cleanup();
    // One kind, a product's own page, or the merchant's own choice: nothing to pick from.
    compare([phone, older, lamp, cable]);
    expect(kinds()).toEqual([]);
    cleanup();
    compare([older, saw, drill], { product: phone });
    expect(kinds()).toEqual([]);
    cleanup();
    compare([phone, saw, older, drill], {}, ["phone", "older", "saw", "drill"]);
    expect(kinds()).toEqual([]);
  });
});

describe("a price on طريق's number plate", () => {
  const plates = (page: Element) => [...page.querySelectorAll<HTMLElement>(".lv-plate:not(.lv-mine)")];

  it("is measured against its own panel, wherever it hangs", () => {
    const products = [{ ...product("one"), price: 12_750_000 }, { ...product("two"), price: 55_000 }];
    const wall = plates(grid("t2_livery", shop({ products })));
    expect(wall).toHaveLength(2);
    for (const plate of wall) expect(plate.closest('[class*="container-type:inline-size"]')?.tagName).toBe("ARTICLE");
    expect(Number(wall[0]!.style.getPropertyValue("--ems"))).toBeGreaterThan(Number(wall[1]!.style.getPropertyValue("--ems")));
  });

  it("stays inside a small panel on a 360 px phone, and can still be read", () => {
    const [most, pad, coin, coinPad, beside] = /\.lv-plate\{--most:([\d.]+)px;--pad:([\d.]+)px;--coin:([\d.]+)px;--coin-pad:([\d.]+)px;--beside:([\d.]+)px\}/.exec(LIVERY_PARTS)!.slice(1).map(Number) as [number, number, number, number, number];
    expect(LIVERY_PARTS).toContain("font-size:min(var(--most),calc((100cqi - var(--beside) - 5px - 2*var(--pad) - 2*var(--coin-pad) - var(--coin)*var(--unit))/var(--ems)))");
    const size = (price: number) => {
      const plate = plates(grid("t2_livery", shop({ products: [{ ...product("one"), price }] })))[0]!;
      const [ems, unit] = ["--ems", "--unit"].map((name) => Number(plate.style.getPropertyValue(name))) as [number, number];
      cleanup();
      return Math.min(most, ((360 - 2 * 16 - 10) / 2 - beside - 5 - 2 * pad - 2 * coinPad - coin * unit) / ems);
    };
    expect(size(55_000)).toBe(most);
    expect(size(1_385_000)).toBeGreaterThan(12.5);
    expect(size(12_750_000)).toBeGreaterThan(11);
  });
});

describe("the row of categories over a look's catalogue", () => {
  const chips = (over: Partial<SectionRenderContext>) =>
    [...grid(ids[0]!, shop(over), { catalog_controls: true, look_id: ids[0] }).querySelectorAll("[data-catalog-rail] button")].map((b) => b.textContent);
  const cables: Category = { id: "cables", name: "كيبلات", slug: "cables", image_url: null };
  const all = { products: [product("one"), product("two")], categories: [LONG, cables], category_product_ids: { long: ["one", "two"], cables: ["two"] } };

  it("leaves out the category the page is already about", () => {
    expect(chips(all).join()).toContain("إكسسوارات");
    const own = chips({ ...all, category: LONG, runtime: { ...shop().runtime, page_id: "category" } });
    expect(own.join()).toContain("كيبلات");
    expect(own.join()).not.toContain("إكسسوارات");
  });
});
