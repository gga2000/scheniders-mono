// @vitest-environment jsdom
// =====================================================================
// A product's real size (looks/t2)
// =====================================================================
// The merchant types how wide, deep and tall a piece is, on the product or
// on one of its sizes. The facts say it, and the appliance shop draws it:
// on the product's own page, in the kitchen, and in the space the shopper
// sets. A shop's own photo is shown whole, whatever its shape.
// =====================================================================

import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, type RenderOptions } from "@testing-library/react";
import type { SectionDefinition, SectionRenderContext } from "./_types";
import { StoreBaseProvider } from "./helpers/store-context";
import { useVariantStore } from "./helpers/variant-store";
import { freeEdges, isBright, isPlain, meltMask, WholePhoto } from "./helpers/whole-photo";
import { fixtureTenant } from "./_pdp-fixtures";
import counter_shelf from "./looks/t2/enamel/counter_shelf";
import fit_finder from "./looks/t2/enamel/fit_finder";
import { findPiece, layPhoto } from "./looks/t2/enamel/piece_photo.client";
import product_size from "./looks/t2/enamel/product_size";
import { STAGE_CROP } from "./looks/t2/page-skin";
import product_facts from "./looks/t2/product_facts";
import { STAGE } from "./pdp_gallery.parts";
import type { Product } from "./types";

type Size = { width_cm: number; depth_cm: number | null; height_cm: number | null };
const cm = (width_cm: number, height_cm: number | null, depth_cm: number | null = null): Size => ({ width_cm, height_cm, depth_cm });

function appliance(id: string, over: Partial<Product> = {}): Product {
  return {
    id,
    slug: id,
    name: id,
    price: 250000,
    stock_quantity: 9,
    reserved_quantity: 0,
    is_archived: false,
    image_url: `https://shop.supabase.co/storage/v1/object/public/${id}.jpg`,
    ...over,
  } as Product;
}

const sizes = (...values: [string, Size | null][]): Partial<Product> => ({
  options: [{ name: "الحجم", option_type: "size", values: values.map(([l]) => l), values_metadata: values.map(([label, size]) => ({ label, ...(size ? { size } : {}) })) }],
});

function draw<P>(def: SectionDefinition<P>, over: Partial<SectionRenderContext>, page?: string[], props: Partial<P> = {}) {
  const ctx = {
    tenant: fixtureTenant,
    products: [],
    categories: [],
    ...over,
    runtime: { page_id: "product", breakpoint: "mobile", locale: "ar", audience_segments: [], ab_test_arms: {}, now: new Date("2026-12-25T00:00:00Z"), page_section_types: page },
  } as unknown as SectionRenderContext;
  return render(<StoreBaseProvider base="">{createElement(def.render, { props: { ...def.defaultProps, ...props }, ctx })}</StoreBaseProvider>).container;
}

const drawn = (page: Element) => page.querySelector("[data-piece-size]")?.getAttribute("data-piece-size");

afterEach(() => {
  cleanup();
  act(() => useVariantStore.setState({ picks: {}, preview: {} }));
});

describe("the facts", () => {
  const fridge = appliance("fridge", { dimensions: cm(60, 180, 68) });

  it("say every side by its name", () => {
    const facts = draw(product_facts, { product: fridge }).querySelector("dl")!;
    expect(facts.querySelector("dt")?.textContent).toBe("الأبعاد");
    expect(facts.querySelector("dd")?.textContent).toBe("عرض 60 × عمق 68 × ارتفاع 180 سم");
  });

  it("lead to a drawing of the size on the same page, unless it cannot be drawn", () => {
    const facts = draw(product_facts, { product: fridge }, ["product_size"]);
    expect(facts.querySelector(`a[href="#${product_size.anchor}"]`)?.textContent).toBe("يدخل بمكانك؟عرض 60 × عمق 68 × ارتفاع 180 سم");
    // Said once: not in the list too.
    expect(facts.querySelector("dl")).toBeNull();
    cleanup();
    // No height, no drawing: the numbers are said.
    const flat = draw(product_facts, { product: { ...fridge, dimensions: cm(60, null) } }, ["product_size"]);
    expect(flat.querySelector("a")).toBeNull();
    expect(flat.querySelector("dl")?.textContent).toContain("عرض 60 سم");
  });

  it("lead nowhere when the drawing is not on the page, or the merchant turned the lines off", () => {
    expect(draw(product_facts, { product: fridge }).querySelector("a")).toBeNull();
    cleanup();
    expect(draw(product_facts, { product: fridge }, ["product_size"], { show_shortcuts: false }).innerHTML).toBe("");
  });
});

describe("the product at its real size", () => {
  it("follows the size the shopper picks, and names it", () => {
    const washer = appliance("washer", { dimensions: cm(60, 85, 60), ...sizes(["7 كيلو", null], ["12 كيلو", cm(68, 98, 70)]) });
    const page = draw(product_size, { product: washer });
    expect(drawn(page)).toBe("60x85");
    act(() => useVariantStore.getState().setPicks("washer", { الحجم: "12 كيلو" }));
    expect(drawn(page)).toBe("68x98");
    expect(page.textContent).toContain("مرسومة بحجم 12 كيلو");
    expect(page.textContent).toContain("العمق 70 سم");
    // A size with no numbers of its own is drawn at the product's.
    act(() => useVariantStore.getState().setPicks("washer", { الحجم: "7 كيلو" }));
    expect(drawn(page)).toBe("60x85");
  });

  it("draws a product sized only on its options, and nothing without a height", () => {
    expect(drawn(draw(product_size, { product: appliance("tv", sizes(["55 إنج", cm(123, 71)])) }))).toBe("123x71");
    cleanup();
    expect(draw(product_size, { product: appliance("tv", { dimensions: cm(123, null) }) }).innerHTML).toBe("");
  });
});

describe("the kitchen", () => {
  const kettle = appliance("kettle", { dimensions: cm(20, 25) });
  const fridge = appliance("fridge", sizes(["18 قدم", cm(70, 178)]));
  const oven = appliance("oven", { dimensions: cm(60, 85) });
  const mixer = appliance("mixer");

  it("stands every piece at its own size, from its options too", () => {
    const page = draw(counter_shelf, { products: [kettle, fridge, mixer, oven] });
    const box = (id: string) => page.querySelector<HTMLElement>(`a[href="/products/${id}"] .en-panel`);
    expect(box("fridge")?.style.height).toBe("calc(var(--cm) * 178)");
    expect(box("kettle")?.style.width).toBe("calc(var(--cm) * 20)");
    // A piece without a size could only stand there at a size we made up.
    expect(page.querySelector('a[href="/products/mixer"]')).toBeNull();
  });

  it("runs on past a phone's edge, which never cuts through a price", () => {
    const mixer = appliance("mixer", { dimensions: cm(34, 39) });
    const wide = (el: Element) => Number(/\* ([\d.]+)\)/.exec((el as HTMLElement).style.width)?.[1]);
    const shops = [
      [fridge, kettle, mixer, oven],
      [oven, kettle, mixer, fridge],
      [kettle, mixer, fridge],
      [fridge, oven, kettle, mixer, { ...kettle, id: "k2", slug: "k2" }, { ...mixer, id: "m2", slug: "m2" }],
      [{ ...fridge, dimensions: cm(91, 180, 70) }, kettle, mixer, oven, { ...kettle, id: "k2", slug: "k2" }],
    ];
    for (const products of shops) {
      const page = draw(counter_shelf, { products });
      const seen = Number((page.querySelector(".en-kitchen") as HTMLElement).style.getPropertyValue("--seen"));
      expect(seen).toBeGreaterThanOrEqual(170);
      expect(seen).toBeLessThanOrEqual(208);
      // Every piece stands in a link as wide as its place; the first of a kitchen stands 4 cm in.
      let at = 4;
      const middles: number[] = [];
      for (const unit of page.querySelectorAll('.en-kitchen .grid > a.group, .en-kitchen .grid > div.row-start-1:not([aria-hidden])')) {
        const places = unit.matches("a") ? [unit] : [...unit.querySelectorAll("a")];
        const width = wide(unit.matches("a") ? unit : unit.querySelector(".en-units")!);
        let x = at + (width - places.reduce((n, a) => n + wide(a), 0)) / 2;
        for (const a of places) {
          middles.push(x + wide(a) / 2);
          x += wide(a);
        }
        at += width;
      }
      expect(middles).toHaveLength(products.length);
      if (at + 4 <= 205) expect(seen).toBeGreaterThanOrEqual(at);
      else for (const middle of middles) expect(Math.abs(seen - middle)).toBeGreaterThanOrEqual(22);
      cleanup();
    }
  });

  it("stays away until three products have a size", () => {
    expect(draw(counter_shelf, { products: [kettle, fridge, mixer] }).innerHTML).toBe("");
  });

  it("offers what fits the space the shopper sets", () => {
    const page = draw(fit_finder, { products: [kettle, fridge, oven] });
    expect(screen.getByRole("button", { name: "fridge" })).toBeTruthy();
    const row = page.querySelector("ul") as HTMLElement;
    row.scrollLeft = -120;
    fireEvent.change(screen.getByRole("slider"), { target: { value: "65" } });
    expect(screen.queryByRole("button", { name: "fridge" })).toBeNull();
    expect(screen.getByRole("button", { name: "oven" }).getAttribute("aria-pressed")).toBe("true");
    // The row stands at its start, where the one in the kitchen is.
    expect(row.scrollLeft).toBe(0);
  });

  it("has every piece standing there already, and asks for a large photo only once the slider rests", () => {
    vi.useFakeTimers();
    const page = draw(fit_finder, { products: [kettle, fridge, oven] });
    const pieces = () => [...page.querySelectorAll(".en-fit a")].map((piece) => [piece.getAttribute("aria-label"), !piece.classList.contains("invisible"), piece.querySelector("img")?.sizes]);
    expect(pieces()).toEqual([["fridge", true, "360px"], ["oven", false, "72px"], ["kettle", false, "72px"]]);
    fireEvent.change(screen.getByRole("slider"), { target: { value: "65" } });
    act(() => void vi.advanceTimersByTime(100));
    fireEvent.change(screen.getByRole("slider"), { target: { value: "30" } });
    act(() => void vi.advanceTimersByTime(200));
    expect(pieces()).toEqual([["fridge", false, "360px"], ["oven", false, "72px"], ["kettle", true, "72px"]]);
    act(() => void vi.advanceTimersByTime(60));
    expect(pieces()).toEqual([["fridge", false, "72px"], ["oven", false, "72px"], ["kettle", true, "360px"]]);
    vi.useRealTimers();
  });
});

describe("a shop's photo at the piece's real size", () => {
  const SIDE = 40;
  type Colour = readonly [number, number, number, number];
  /** A photo of `SIDE` pixels to a side: a piece from `left`, `top` to before `right`, `bottom`, on a ground. */
  const photo = (ground: (x: number, y: number) => Colour, [left, top, right, bottom]: readonly number[], piece: Colour = [40, 40, 44, 255]) =>
    Array.from({ length: SIDE * SIDE }, (_, i) => [i % SIDE, Math.floor(i / SIDE)] as const).flatMap(([x, y]) => (x >= left && x < right && y >= top && y < bottom ? piece : ground(x, y)));
  const fridge = [14, 4, 26, 36];
  const found = { left: 14 / SIDE, top: 4 / SIDE, width: 12 / SIDE, height: 32 / SIDE };

  it("finds the piece on a plain ground, a white one on white too, and leaves out a speck", () => {
    const white: Colour = [255, 255, 255, 255];
    expect(findPiece(photo(() => white, fridge), SIDE)).toEqual({ ...found, ground: "rgb(255 255 255)" });
    expect(findPiece(photo(() => white, fridge, [232, 233, 232, 255]), SIDE)).toMatchObject(found);
    expect(findPiece(photo((x, y) => (x === 3 && y === 30 ? [0, 0, 0, 255] : white), fridge), SIDE)).toMatchObject(found);
    // Light that falls off towards the floor is still one ground.
    expect(findPiece(photo((_, y) => [250 - y / 4, 250 - y / 4, 250 - y / 4, 255], fridge), SIDE)).toMatchObject(found);
  });

  it("knows a photo with nothing behind the piece, and one taken in a room", () => {
    expect(findPiece(photo(() => [0, 0, 0, 0], fridge), SIDE)).toEqual({ ...found, ground: null });
    expect(findPiece(photo((_, y) => (y > 24 ? [150, 130, 110, 255] : [225, 228, 226, 255]), fridge), SIDE)).toBeNull();
    // Nothing on it, nothing to find.
    expect(findPiece(photo(() => [255, 255, 255, 255], [0, 0, 0, 0]), SIDE)).toBeNull();
  });

  it("stands the piece on the floor of its frame, as large as the frame lets it", () => {
    const of = (lay: Record<string, unknown>, key: string) => Number.parseFloat(String(lay[key])) / 100;
    // The frame is 60 by 178 cm; the piece fills its height, or its width once it is the wider one.
    for (const [piece, shape] of [[found, 1], [{ left: 0.1, top: 0.2, width: 0.8, height: 0.7 }, 0.75], [{ left: 0.3, top: 0.1, width: 0.5, height: 0.5 }, 1.5]] as const) {
      const frame = 60 / 178;
      const lay = layPhoto({ ...piece, ground: null }, shape, frame);
      const [left, top, width, height] = ["left", "top", "width", "height"].map((key) => of(lay, key));
      // The photo keeps its shape…
      expect((width * frame) / height).toBeCloseTo(shape, 2);
      // …and the piece stands in the middle, its foot on the floor, filling one way and never leaving the other.
      expect(left + (piece.left + piece.width / 2) * width).toBeCloseTo(0.5, 2);
      expect(top + (piece.top + piece.height) * height).toBeCloseTo(1, 2);
      expect(Math.max(piece.width * width, piece.height * height)).toBeCloseTo(1, 2);
    }
  });
});

describe("a shop's own photo", () => {
  it("covers a box of its own shape, and shows whole in any other", () => {
    expect(freeEdges(1, 1)).toBeNull();
    expect(freeEdges(1, 1.04)).toBeNull();
    expect(freeEdges(0.75, 1)).toMatchObject({ axis: "x", bar: 0.125, zoom: 1 });
    // How much may be cut is the caller's to say: enough of it, and the photo covers the box;
    // not enough, and the photo stands that much larger in it.
    expect(freeEdges(0.75, 1, 0.3)).toBeNull();
    expect(freeEdges(0.5, 1, 0.2)).toMatchObject({ axis: "x", bar: 0.1875, zoom: 1.25 });
    // Not measured yet.
    expect(freeEdges(Number.NaN, 1)).toBeNull();
  });

  it("covers a box that lacks but a sliver of it once all that may be cut is cut", () => {
    expect(freeEdges(0.77, 1, 0.2)).toBeNull();
    expect(freeEdges(0.735, 1, 0.2)).toMatchObject({ axis: "x", zoom: 1.25 });
  });

  it("melts at its two free edges, where its own ground carries on", () => {
    // A square photo in a box three times as tall: a third of it, in the middle, comes up over a tenth of its own height.
    expect(meltMask(freeEdges(1, 1 / 3)!)).toBe(
      "linear-gradient(to bottom,rgb(0 0 0/0) 33.3%,rgb(0 0 0/0.16) 34.2%,rgb(0 0 0/0.5) 35%,rgb(0 0 0/0.84) 35.8%,rgb(0 0 0/1) 36.7%,rgb(0 0 0/1) 63.3%,rgb(0 0 0/0.84) 64.2%,rgb(0 0 0/0.5) 65%,rgb(0 0 0/0.16) 65.8%,rgb(0 0 0/0) 66.7%)",
    );
    // A tall photo in a wide box melts at its sides.
    expect(meltMask(freeEdges(0.5, 1)!)).toMatch(/^linear-gradient\(to right,rgb\(0 0 0\/0\) 25%/);
    // The mask grows with a photo that stands larger, so it melts at the same place on the photo.
    expect(meltMask(freeEdges(0.5, 1, 0.2)!)).toBe(meltMask(freeEdges(0.5, 1)!));
  });

  it("is never cut when it was taken on a plain ground, whose colour carries on unseen", () => {
    const ground = (...shades: number[]) => shades.flatMap((v) => [v, v, v, 255]);
    const wall = Array.from({ length: 64 }, (_, i) => 238 - Math.round(i / 2));
    // White, a studio's fall of light, a photo already cut out, a cable that runs off the photo.
    expect(isPlain(ground(...Array<number>(64).fill(255)))).toBe(true);
    expect(isPlain(ground(...wall))).toBe(true);
    expect(isPlain(Array<number>(256).fill(0))).toBe(true);
    expect(isPlain(ground(20, 20, 20, ...Array<number>(61).fill(250)))).toBe(true);
    // A table in front of a wall, a full shop.
    expect(isPlain(ground(...Array<number>(32).fill(230), ...Array<number>(32).fill(120)))).toBe(false);
    expect(isPlain(ground(...Array.from({ length: 64 }, (_, i) => (i % 3) * 90)))).toBe(false);
  });

  it("shines when its rim is nearly white all round", () => {
    const rim = (white: number, other: number) => [...Array<number[]>(white).fill([236, 238, 240, 255]), ...Array<number[]>(other).fill([150, 120, 90, 255])].flat();
    expect(isBright(rim(128, 0))).toBe(true);
    // A cable or a shadow at one side changes nothing; a table under it does.
    expect(isBright(rim(110, 18))).toBe(true);
    expect(isBright(rim(80, 48))).toBe(false);
    // Already cut out, and one that could not be read.
    expect(isBright(Array<number>(512).fill(0))).toBe(false);
    expect(isBright([])).toBe(false);
  });

  /** One of 3:4 in a square box of 400, in the frame `frame` gives it once it says what it stands on. */
  async function inSquare(frame: (el: HTMLElement) => { width: number; height: number }, options?: RenderOptions) {
    const { container } = render(<WholePhoto src="https://shop.example/phone.jpg" alt="phone" sizes="100vw" crop={0.12} />, options);
    const box = container.querySelector<HTMLElement>("[data-photo-frame]");
    const img = container.querySelector("img");
    if (!box || !img) throw new Error("no photo");
    const has = (el: Element, sizes: Record<string, () => unknown>) =>
      Object.entries(sizes).forEach(([key, get]) => Object.defineProperty(el, key, { configurable: true, get }));
    has(container, { clientWidth: () => 400, clientHeight: () => 400 });
    has(box, { offsetParent: () => container, clientWidth: () => frame(box).width, clientHeight: () => frame(box).height });
    has(img, { complete: () => true, naturalWidth: () => 750, naturalHeight: () => 1000 });
    await act(async () => void fireEvent.load(img));
    return { box, img };
  }

  it("says its shape and what it stands on, and carries its ground on where it fills the box", async () => {
    const { box, img } = await inSquare(() => ({ width: 400, height: 400 }));
    expect(box.dataset.ground).toBe("own");
    expect(box.style.getPropertyValue("--photo-shape")).toBe("0.75");
    expect(box.querySelectorAll("canvas")).toHaveLength(2);
    expect(img.style.maskImage).toContain("linear-gradient");
  });

  it("tells its shape to the part of the look round it that takes it", async () => {
    // A print on Workshop's wall: its painted place and its shade have the photo's shape too.
    const { box } = await inSquare(() => ({ width: 400, height: 400 }), { wrapper: ({ children }) => <a data-takes-shape="">{children}</a> });
    expect(box.closest<HTMLElement>("a")!.style.getPropertyValue("--photo-shape")).toBe("0.75");
    expect(box.style.getPropertyValue("--photo-shape")).toBe("");
  });

  it("tells only a look that asks whether it shines", async () => {
    const pen = { drawImage: () => undefined, clearRect: () => undefined, getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4).fill(250) }) };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(pen as unknown as null);
    const square = { width: 400, height: 400 };
    expect((await inSquare(() => square)).box.hasAttribute("data-bright")).toBe(false);
    const asked = await inSquare((el) => {
      el.style.setProperty("--asks-bright", "1");
      return square;
    });
    expect(asked.box.hasAttribute("data-bright")).toBe(true);
    vi.restoreAllMocks();
  });

  it("may lose more in a large tile whose wall says so", async () => {
    const { box, img } = await inSquare((el) => {
      el.style.setProperty("--photo-crop", "0.26");
      return { width: 400, height: 400 };
    });
    expect(box.querySelectorAll("canvas")).toHaveLength(0);
    expect(img.className).toContain("object-cover");
  });

  it("has sharp edges and nothing beside it in a frame that takes its shape", async () => {
    // What `keepsShape` (looks/t2/page-skin) does with it on a phone's product page.
    const { box, img } = await inSquare((el) => ({ width: el.dataset.ground === "own" ? (400 * Number(el.style.getPropertyValue("--photo-shape"))) / (1 - STAGE_CROP) : 400, height: 400 }));
    expect(box.querySelectorAll("canvas")).toHaveLength(0);
    expect(img.style.maskImage).toBe("");
    expect(img.className).toContain("object-cover");
  });

  it("gives up less for a wider place on the product page than the page lets it", () => {
    expect(STAGE.crop).toBeGreaterThan(STAGE_CROP);
    for (const photo of [0.46, 0.5625, 0.75, 0.8, 0.95]) expect(freeEdges(photo, Math.min(1, photo / (1 - STAGE_CROP)), STAGE.crop)).toBeNull();
  });
});
