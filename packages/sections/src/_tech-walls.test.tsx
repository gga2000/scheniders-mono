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

describe("Workshop's wall on a phone", () => {
  it("hangs one tool in five alone, larger and beside its tag, and never two of them in a row", () => {
    const alone = (n: number) => tilesOf(WORKSHOP_PARTS, "ws-wall", ON_PHONE, 2, n).flatMap((t, i) => (t.columns === 2 ? [i + 1] : []));
    expect([1, 2, 3, 4, 5, 6, 7, 8].map(alone)).toEqual([[1], [], [3], [], [3], [3, 6], [3], [3, 8]]);
    expect(alone(20)).toEqual([3, 8, 13, 18]);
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

describe("Enamel's machines that are too heavy for a shelf", () => {
  const rules = [...inside(ENAMEL_PARTS.replace(/\/\*[^]*?\*\//g, ""), ON_PHONE).matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector = "", body = ""]) => ({ selector: selector.trim(), body }));
  /** The cards whose shelf a rule changes. (jsdom finds nothing by `:is(…)>x`, so ask the card itself.) */
  const cardsWhose = (body: string) => {
    const mine = rules.filter((r) => r.selector.includes("[data-floor]") && r.body.includes(body)).flatMap((r) => r.selector.split(/,(?=\.en-cupboards)/));
    if (mine.length === 0 || !mine.every((selector) => selector.endsWith(">.en-shelf"))) throw new Error(`no rule for a heavy machine's shelf says ${body}`);
    return mine.map((selector) => selector.slice(0, -">.en-shelf".length));
  };
  const floor = cardsWhose("height:");
  const twice = cardsWhose("width:200%");
  const fromTheStart = cardsWhose("margin-inline-start:-100%");
  const hidden = cardsWhose("visibility:hidden");
  const onTheWall = cardsWhose("z-index:1");
  /** Every card whose shelf or whose machine is hung this high on the wall. */
  const hung = rules.filter((r) => r.selector.includes("[data-floor]") && r.body.startsWith("translate:0 -")).flatMap((r) => r.selector.split(/,(?=\.en-cupboards)/));

  it("stand on a phone's floor, one strip from edge to edge, and what is light beside one stands on a wall shelf over it", () => {
    for (const n of [1, 2, 3, 4, 5, 6]) {
      for (const tower of [0, ...COUNTS.slice(0, n)]) {
        const rows = layOut(tilesOf(ENAMEL_PARTS, "en-cupboards", ON_PHONE, 2, n, tower ? [tower] : []), 2, true);
        for (let set = 0; set < 2 ** n; set += 1) {
          const heavy = (at: number | undefined): at is number => at !== undefined && at !== tower && (set & (1 << (at - 1))) > 0;
          const box = document.createElement("div");
          box.className = "en-cupboards";
          const cards = COUNTS.slice(0, n).map((at) => {
            const card = document.createElement("article");
            card.classList.toggle("en-tower", at === tower);
            card.toggleAttribute("data-floor", at === tower || heavy(at));
            return card;
          });
          box.append(...cards);
          const standing = (selectors: string[]) => cards.flatMap((card, i) => (i + 1 !== tower && selectors.some((selector) => card.matches(selector)) ? [i + 1] : []));
          const pairs = rows.flatMap(([a = 0, b = 0]) => (a === b ? [] : [[Math.min(a, b), Math.max(a, b)] as const]));
          const both = pairs.filter(([a, b]) => heavy(a) && heavy(b));
          const [heavyFirst, lightFirst] = [pairs.filter(([a, b]) => heavy(a) && !heavy(b)), pairs.filter(([a, b]) => !heavy(a) && heavy(b))];
          const which = `${n} products, tower ${tower}, heavy ${COUNTS.slice(0, n).filter(heavy)}`;
          expect(standing(floor), which).toEqual(COUNTS.slice(0, n).filter(heavy));
          expect(standing(twice), which).toEqual([...both.map(([a]) => a), ...heavyFirst.map(([a]) => a), ...lightFirst.map(([, b]) => b)].sort());
          expect(standing(fromTheStart), which).toEqual(lightFirst.map(([, b]) => b).sort());
          expect(standing(hidden), which).toEqual(both.map(([, b]) => b).sort());
          expect(standing(onTheWall), which).toEqual([...heavyFirst.map(([, b]) => b), ...lightFirst.map(([a]) => a)].sort());
        }
      }
    }
  });

  it("leaves a light thing's shelf under it when it is hung on the wall, and a framed photo's where it was", () => {
    for (const card of onTheWall) {
      expect(hung).toContain(`${card}>.en-inside:not(.en-print)`);
      expect(hung).toContain(`${card}>.en-inside:not(.en-print)+.en-shelf`);
    }
    expect(hung).toHaveLength(2 * onTheWall.length);
  });

  it("are our own cut-outs from 60 cm up; a shop's photo keeps the shelf, for its own floor is in it", () => {
    const Card = t2Looks.grids?.[ENAMEL_ID]?.Card;
    if (!Card) throw new Error("no card for Enamel");
    const card = (image_url: string, height_cm: number, width_cm = 60) => {
      const product = { id: "p", slug: "p", name: "غسالة", price: 520_000, image_url, stock_quantity: 5, reserved_quantity: 0, dimensions: { width_cm, height_cm, depth_cm: 55 } } as unknown as Product;
      const { container } = render(createElement(StoreBaseProvider, { base: "" }, createElement(Card, { product, locale: "ar", index: 0, priority: false, lowStockThreshold: 3 })));
      return { floor: container.querySelector("article[data-floor]") !== null, drawn: Number(container.querySelector<HTMLElement>(".en-sized")?.style.getPropertyValue("--drawn") ?? Number.NaN) };
    };
    const ours = "/example-products/looks/t2_enamel/washer.webp";
    expect(card(ours, 85).floor).toBe(true);
    expect(card(ours, 39).floor).toBe(false);
    expect(card("https://shop.supabase.co/storage/v1/object/public/washer.jpg", 85)).toEqual({ floor: false, drawn: Number.NaN });
    // The smaller the thing, the smaller it is drawn, and never too small to see.
    const [fridge, washer, mixer, kettle] = [card(ours, 176), card(ours, 85), card(ours, 39, 34), card(ours, 22, 22)].map((c) => c.drawn);
    expect(fridge).toBeGreaterThan(washer);
    expect(washer).toBe(1);
    expect(mixer).toBeLessThan(0.75);
    expect(kettle).toBeLessThan(mixer);
    expect(kettle).toBeGreaterThan(0.5);
    // A microwave is wider than it is high: its place is as low as the drawing.
    expect(card(ours, 30, 48).drawn).toBeCloseTo(0.787 * (30 / 48), 2);
  });

  it("puts every product of a row on one shelf, whatever its photo: the row's lines are shared", () => {
    expect(ENAMEL_PARTS).toContain(".en-cupboards>*{grid-row:span 4}");
    expect(ENAMEL_PARTS).toContain(".en-cupboards>article{display:grid;grid-template:subgrid/minmax(0,1fr)}");
    const Card = t2Looks.grids?.[ENAMEL_ID]?.Card;
    if (!Card) throw new Error("no card for Enamel");
    const product = { id: "p", slug: "p", name: "غسالة", price: 520_000, image_url: "https://x.example/p.jpg", stock_quantity: 5, reserved_quantity: 0 } as unknown as Product;
    const { container } = render(createElement(StoreBaseProvider, { base: "" }, createElement(Card, { product, locale: "ar", index: 0, priority: false, lowStockThreshold: 3 })));
    const lines = [...(container.querySelector("article")?.children ?? [])].filter((e) => e.tagName !== "STYLE");
    expect(lines.map((e) => e.className.split(" ")[0])).toEqual(["en-inside", "en-shelf", "en-label", "flex"]);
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
