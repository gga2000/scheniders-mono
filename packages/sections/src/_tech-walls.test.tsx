// @vitest-environment jsdom
// =====================================================================
// The product walls of the tech looks (looks/t2/wall.ts)
// =====================================================================
// A wall gives its tiles their shape by the place they stand in. These tests
// read the rules a store really gets, lay 1 to 40 tiles out the way a browser
// does, and look for holes.
// =====================================================================

import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { drawInTestBrowser } from "./_every-section";
import { StoreBaseProvider } from "./helpers/store-context";
import { freeEdges } from "./helpers/whole-photo";
import { t2Looks } from "./looks/t2";
import { ENAMEL_PARTS } from "./looks/t2/enamel/css";
import { ENAMEL_ID, LIVERY_ID, NIGHTDESK_ID, VOLT_ID, WORKSHOP_ID } from "./looks/t2/ids";
import { LIVERY_PARTS } from "./looks/t2/livery/css";
import { NIGHT_PARTS } from "./looks/t2/nightdesk/css";
import { VOLT_PARTS } from "./looks/t2/volt/css";
import { ON_COMPUTER, ON_PHONE } from "./looks/t2/wall";
import { WORKSHOP_PARTS } from "./looks/t2/workshop/css";
import type { Product } from "./types";

drawInTestBrowser();

interface Tile {
  /** The column it must start in; 0 = the first one with room. */
  start: number;
  columns: number;
  rows: number;
}

/** What the blocks of one `@media` hold. */
function inside(css: string, media: string): string {
  let text = "";
  for (let at = css.indexOf(`${media}{`); at >= 0; at = css.indexOf(`${media}{`, at + 1)) {
    let end = at + media.length + 1;
    for (let open = 1; open > 0; end += 1) open += css[end] === "{" ? 1 : css[end] === "}" ? -1 : 0;
    text += css.slice(at + media.length + 1, end - 1);
  }
  return text;
}

const names = (selector: string): number => (selector.match(/[.:][a-z][\w-]*/g) ?? []).length;
/** How much a selector weighs; `:is()` weighs what its heaviest part does. */
function weight(selector: string): number {
  const [, before = selector, parts = ""] = /^(.*?):is\((.*)\)$/.exec(selector) ?? [];
  return names(before) + Math.max(0, ...parts.split(/,(?![^(]*\))/).map(names));
}

const lineOf = (value: string, across: number): Pick<Tile, "start" | "columns"> => {
  const [, start, span] = /^(?:(\d+)\s*\/\s*)?(?:span (\d+)|-1)$/.exec(value) ?? [];
  if (!start && !span) throw new Error(`a grid line this test does not know: ${value}`);
  return { start: Number(start ?? 0), columns: span ? Number(span) : across };
};

/** The tiles of a wall of `count`, as the look's own rules shape them. `towers`:
 *  the places of Enamel's products that are taller than a shelf is high. */
function tilesOf(css: string, wall: string, media: string, across: number, count: number, towers: readonly number[] = []): Tile[] {
  const rules = [...inside(css.replace(/\/\*[^]*?\*\//g, ""), media).matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map(([, selector = "", body = ""]) => ({ selector: selector.trim(), column: /grid-column:([^;]+)/.exec(body)?.[1], row: /grid-row:span (\d)/.exec(body)?.[1] }))
    .filter((r) => r.selector.startsWith(`.${wall}>`) && (r.column || r.row))
    .sort((a, b) => weight(a.selector) - weight(b.selector));
  const box = document.createElement("div");
  box.className = wall;
  box.append(...Array.from({ length: count }, () => document.createElement("article")));
  towers.forEach((at) => box.children[at - 1]?.classList.add("en-tower"));
  return [...box.children].map((tile) => {
    const mine = rules.filter((r) => tile.matches(r.selector));
    const column = mine.findLast((r) => r.column)?.column;
    return { ...(column ? lineOf(column, across) : { start: 0, columns: 1 }), rows: Number(mine.findLast((r) => r.row)?.row ?? 1) };
  });
}

/** Each row of the wall as the browser fills it: a tile's number, or nothing.
 *  A dense grid looks for room from its first row again for every tile. */
function layOut(tiles: Tile[], across: number, dense: boolean): (number | undefined)[][] {
  const rows: (number | undefined)[][] = [];
  const row = (r: number) => (rows[r] ??= Array.from({ length: across }, () => undefined));
  let next = { row: 0, column: 0 };
  tiles.forEach((t, n) => {
    for (let r = dense ? 0 : next.row; ; r += 1) {
      const fits = (c: number) => Array.from({ length: t.rows }, (_, i) => row(r + i).slice(c, c + t.columns)).every((cells) => cells.every((x) => x === undefined));
      const starts = t.start ? [t.start - 1] : Array.from({ length: across - t.columns + 1 }, (_, c) => c);
      const at = starts.find((c) => (dense || r > next.row || c >= next.column) && fits(c));
      if (at === undefined) continue;
      for (let i = 0; i < t.rows; i += 1) row(r + i).fill(n + 1, at, at + t.columns);
      next = { row: r, column: at + t.columns };
      return;
    }
  });
  return rows.filter((cells) => cells.some((x) => x !== undefined));
}

const COUNTS = Array.from({ length: 40 }, (_, i) => i + 1);
const holesIn = (rows: (number | undefined)[][]) => rows.flat().filter((x) => x === undefined).length;

describe.each([
  ["Volt", VOLT_PARTS, "volt-wall"],
  ["Night desk", NIGHT_PARTS, "nd-wall"],
  ["Livery", LIVERY_PARTS, "lv-wall"],
])("%s's wall", (_, css, wall) => {
  it("has a large tile at its head, on a phone and on a computer", () => {
    for (const [media, across] of [[ON_PHONE, 2], [ON_COMPUTER, 4]] as const) {
      expect(tilesOf(css, wall, media, across, 12)[0]?.columns).toBe(2);
      expect(tilesOf(css, wall, media, across, 12).filter((t) => t.columns === 1).length).toBeGreaterThan(3);
    }
  });

  it.each([
    ["phone", ON_PHONE, 2],
    ["computer", ON_COMPUTER, 4],
  ] as const)("leaves no hole on a %s, whatever the number", (_screen, media, across) => {
    const holed = COUNTS.filter((n) => holesIn(layOut(tilesOf(css, wall, media, across, n), across, true)) > 0);
    expect(holed).toEqual([]);
  });
});

describe.each([
  ["Enamel", ENAMEL_PARTS, "en-cupboards"],
  ["Workshop", WORKSHOP_PARTS, "ws-wall"],
])("%s's wall", (_, css, wall) => {
  it("leaves no hole on a phone, whatever the number", () => {
    const holed = COUNTS.filter((n) => holesIn(layOut(tilesOf(css, wall, ON_PHONE, 2, n), 2, false)) > 0);
    expect(holed).toEqual([]);
  });

  it("stands every row in the middle of a computer, four across", () => {
    for (const n of COUNTS) {
      const rows = layOut(tilesOf(css, wall, ON_COMPUTER, 24, n), 24, false);
      expect(rows, `${n} products`).toHaveLength(Math.ceil(n / 4));
      rows.forEach((cells, r) => {
        const from = cells.findIndex((x) => x !== undefined);
        const to = cells.findLastIndex((x) => x !== undefined);
        // Nothing empty between two tiles, and as much room on one side as on the other.
        expect(cells.slice(from, to + 1), `${n} products, row ${r + 1}`).not.toContain(undefined);
        expect(from, `${n} products, row ${r + 1}`).toBe(23 - to);
      });
    }
  });
});

describe("Enamel's fridges and other towers", () => {
  const onPhone = (count: number, towers: number[]) => tilesOf(ENAMEL_PARTS, "en-cupboards", ON_PHONE, 2, count, towers);

  it("give the first of them a phone's whole width and leave no hole, wherever it stands and however many there are", () => {
    for (const n of COUNTS.slice(0, 13)) {
      for (const at of COUNTS.slice(0, n)) {
        for (const towers of [[at], [at, at + 1], COUNTS.slice(at - 1)]) {
          const tiles = onPhone(n, towers);
          const wide = tiles.flatMap((t, i) => (t.columns === 2 ? [i + 1] : []));
          expect(wide, `${n} products, towers ${towers}`).toContain(at);
          // One more only when the rest is an odd number: then the last of them.
          expect(wide.length, `${n} products, towers ${towers}`).toBe(n % 2 ? 1 : 2);
          expect(holesIn(layOut(tiles, 2, true)), `${n} products, towers ${towers}`).toBe(0);
        }
      }
    }
  });

  it("change nothing on a computer", () => {
    expect(tilesOf(ENAMEL_PARTS, "en-cupboards", ON_COMPUTER, 24, 9, [2, 5])).toEqual(tilesOf(ENAMEL_PARTS, "en-cupboards", ON_COMPUTER, 24, 9));
  });

  it("are told by the height the shop wrote, which stands beside them", () => {
    const Card = t2Looks.grids?.[ENAMEL_ID]?.Card;
    if (!Card) throw new Error("no card for Enamel");
    const drawn = (height_cm: number | null) => {
      const product = { id: "p", slug: "p", name: "ثلاجة", price: 685_000, image_url: "/example-products/looks/t2_enamel/fridge.webp", stock_quantity: 5, reserved_quantity: 0, dimensions: { width_cm: 60, height_cm, depth_cm: 65 } } as unknown as Product;
      return render(createElement(StoreBaseProvider, { base: "" }, createElement(Card, { product, locale: "ar", index: 0, priority: false, lowStockThreshold: 3 }))).container;
    };
    expect(drawn(176).querySelector("article.en-tower .en-height")?.textContent?.replace(/\s+/g, " ").trim()).toBe("176 سم");
    for (const low of [99, null]) expect(drawn(low).querySelector(".en-tower, .en-height")).toBeNull();
  });
});

describe("a tile", () => {
  const product = { id: "p", slug: "p", name: "سماعة بلوتوث", price: 25_000, image_url: "https://x.example/p.jpg", stock_quantity: 5, reserved_quantity: 0 } as unknown as Product;
  const LOOKS = [VOLT_ID, NIGHTDESK_ID, ENAMEL_ID, LIVERY_ID, WORKSHOP_ID];
  const draw = (id: string, over: Partial<Product> = {}, index = 0): Element => {
    const Card = t2Looks.grids?.[id]?.Card;
    if (!Card) throw new Error(`no card for ${id}`);
    const props = { product: { ...product, ...over }, locale: "ar" as const, index, priority: false, lowStockThreshold: 3 };
    const card = render(createElement(StoreBaseProvider, { base: "" }, createElement(Card, props))).container.querySelector("article");
    if (!card) throw new Error("no card");
    return card;
  };

  it.each(LOOKS)("%s draws a product the same wherever it was first, so sorting changes nothing in it", (id) => {
    const drawn = (index: number) => {
      const card = draw(id, {}, index);
      // The board's one light filter comes with its first tool.
      card.querySelectorAll("svg:has(filter)").forEach((svg) => svg.remove());
      return card.outerHTML.replace(/ sizes="[^"]*"/g, "");
    };
    expect(drawn(3)).toBe(drawn(0));
  });

  it.each(LOOKS)("%s shows the first letter of a product that has no photo", (id) => {
    expect(draw(id, { image_url: null }).querySelector("[data-name-letter]")?.textContent).toBe("س");
  });

  it.each(LOOKS)("%s is covered by a shop's own photo, upright from a phone or square, with nothing melted beside it", (id) => {
    const frame = draw(id).querySelector("[data-photo-frame]");
    const [, width, height] = /aspect-\[(\d+)\/(\d+)\]/.exec(frame?.closest('[class*="aspect-["]')?.className ?? "") ?? [];
    const crop = Number(/--photo-crop,([\d.]+)/.exec(frame?.querySelector("img")?.getAttribute("style") ?? "")?.[1]);
    expect(crop).toBeGreaterThan(0);
    for (const photo of [3 / 4, 4 / 5, 1]) expect(freeEdges(photo, Number(width) / Number(height), crop)).toBeNull();
  });

  it("Volt's lying tile on a phone is as tall as its photo can cover, however much there is to say beside it", () => {
    const told = (rule: RegExp) => Number(rule.exec(VOLT_PARTS)?.[1] ?? Number.NaN);
    const tall = told(/\[data-own\]\{min-height:min\((\d+)vw,440px\)/);
    const wide = told(/\.vt-photo\{position:absolute;[^}]*width:(\d+)%/);
    const crop = told(/\[data-own\] \.vt-photo\{--photo-crop:([.\d]+)\}/);
    expect(Math.min(tall, wide, crop)).toBeGreaterThan(0);
    for (const screen of [360, 390, 430]) for (const photo of [3 / 4, 0.89, 1]) expect(freeEdges(photo, ((screen - 16) * wide) / (screen * tall), crop)).toBeNull();
    // The facts take the room that is left, and never make it taller.
    expect(VOLT_PARTS).toMatch(/\[data-own\] \.vt-specs\{flex:1 1 0;min-height:0;/);
  });

  it.each([VOLT_ID, ENAMEL_ID, LIVERY_ID, WORKSHOP_ID])("%s plays a clip on the photo itself, not on the room a photo of another shape leaves beside it", (id) => {
    expect(draw(id, { clip: { url: "https://x.example/c.mp4", seconds: 6, sound: false } }).querySelector("[data-photo-frame]>[data-clip]")).toBeTruthy();
  });

  it.each(LOOKS)("%s opens the product from its price too, and leaves its button a tap of its own", (id) => {
    const says = (e: Element | null, ...words: string[]) => (e?.getAttribute("class") ?? "").split(/\s+/).some((c) => words.includes(c));
    /** Does a finger on it stop there? The nearest word on the way up decides. */
    const takesTap = (e: Element | null): boolean => {
      if (!e || says(e, "pointer-events-auto") || says(e.parentElement, "[&>*]:pointer-events-auto")) return true;
      return !says(e, "pointer-events-none") && takesTap(e.parentElement);
    };
    for (const over of [{}, { compare_at_price: 30_000 }, { sold_by_variant: true }, { stock_quantity: 0 }]) {
      const card = draw(id, over);
      const link = card.querySelector("h3 a");
      if (!link) throw new Error("the name is no link");
      // The name's link is stretched over the whole tile; what is placed after it lies over it.
      expect(says(link, "after:absolute") && says(link, "after:inset-0")).toBe(true);
      const liesOver = (e: Element | null): boolean =>
        !!e && !e.contains(link) && ((says(e, "relative", "absolute", "z-10") && !!(link.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING)) || liesOver(e.parentElement));
      const words = [...card.querySelectorAll("bdi,span")].filter((e) => e.childElementCount === 0 && /^(25,000|اختار)$/.test(e.textContent ?? ""));
      expect(words.length).toBeGreaterThan(0);
      expect(words.filter((e) => liesOver(e) && takesTap(e) && !e.closest("a")).map((e) => e.textContent)).toEqual([]);
      const button = card.querySelector("button");
      if (button) expect(takesTap(button)).toBe(true);
    }
  });

  it.each([VOLT_ID, NIGHTDESK_ID, LIVERY_ID])("%s points on with an arrow after the word, for a product with something to choose", (id) => {
    const word = [...draw(id, { sold_by_variant: true }).querySelectorAll("span")].find((span) => span.children.length === 0 && span.textContent === "اختار");
    expect(word?.nextElementSibling?.tagName).toBe("svg");
  });

  it("lays nothing over the photo on Volt's tiles: the way to buy stands beside the price", () => {
    for (const over of [{}, { sold_by_variant: true }]) {
      const card = draw(VOLT_ID, over);
      expect(card.querySelector(".vt-buy .vt-price")).toBeTruthy();
      expect(card.querySelector(".vt-buy .vt-put")).toBeTruthy();
      expect(card.querySelector(".vt-photo .vt-put, .vt-photo button")).toBeNull();
    }
  });

  it("has one corner of Workshop's price tag for the button: a plus, an arrow where there is something to choose, nothing once sold out", () => {
    const corner = (over: Partial<Product>) => draw(WORKSHOP_ID, over).querySelector(".ws-tag .ws-put");
    expect(corner({})?.querySelector("button")?.getAttribute("aria-label")).toBe("ضيف سماعة بلوتوث للسلة");
    expect(corner({ sold_by_variant: true })?.querySelector("button")).toBeNull();
    expect(corner({ sold_by_variant: true })?.querySelector("svg")).toBeTruthy();
    expect(corner({ stock_quantity: 0 })).toBeNull();
  });

  it("the wall these rules shape is the one each look draws, and its last tile, that opens the rest of the list, wears the look too", () => {
    const walls = [
      [VOLT_ID, VOLT_PARTS, "volt-wall", "grid-flow-dense"],
      [NIGHTDESK_ID, NIGHT_PARTS, "nd-wall", "grid-flow-dense"],
      [LIVERY_ID, LIVERY_PARTS, "lv-wall", "grid-flow-dense"],
      // A computer's rows stand in the middle: their sides stay free.
      [ENAMEL_ID, ENAMEL_PARTS, "en-cupboards", "max-lg:grid-flow-dense"],
      [WORKSHOP_ID, WORKSHOP_PARTS, "ws-wall", undefined],
    ] as const;
    for (const [id, css, wall, dense] of walls) {
      const classes = t2Looks.grids?.[id]?.gridClassName.split(" ") ?? [];
      expect(classes).toContain(wall);
      expect(classes.find((c) => c.endsWith("grid-flow-dense"))).toBe(dense);
      expect(css).toContain(`.${wall}>[data-load-more]{`);
    }
  });
});
