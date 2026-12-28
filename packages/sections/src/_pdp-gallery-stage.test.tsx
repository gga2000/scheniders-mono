// @vitest-environment jsdom
// =====================================================================
// pdp_gallery — look "stage"
// =====================================================================
// One frame the photos slide through. The row is the browser's own scroller,
// so the photo on show is read from where it stands, and only that photo and
// its neighbours are downloaded. A picked colour's photo comes in over the one
// that stands there, which goes only once it is covered.
// =====================================================================

import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { SectionRenderContext } from "./_types";
import { fixtureTenant } from "./_pdp-fixtures";
import { StoreBaseProvider } from "./helpers/store-context";
import { useVariantStore } from "./helpers/variant-store";
import pdp_gallery from "./pdp_gallery";
import type { Product } from "./types";

// jsdom has no such event, and React would then listen for an old name of it.
vi.hoisted(() => vi.stubGlobal("AnimationEvent", Event));

const WIDTH = 400;
const url = (n: number | string) => `https://cdn.example.com/p${n}.jpg`;
const product = {
  id: "p-1",
  name: "سماعة",
  price: 35000,
  stock_quantity: 9,
  reserved_quantity: 0,
  is_archived: false,
  images: [1, 2, 3, 4].map(url),
} as Product;
/** One sold in colours, each with a photo of its own. */
const colours = {
  image_url: url("orange"),
  images: [],
  variants: ["orange", "black", "silver"].map((c) => ({ id: c, product_id: "p-1", name: c, price: 1, stock_quantity: 1, image_url: url(c) })),
};

function draw(over: { locale?: "ar" | "en" | "ku"; product?: Partial<Product>; props?: Partial<typeof pdp_gallery.defaultProps> } = {}) {
  const ctx = {
    tenant: fixtureTenant,
    products: [],
    categories: [],
    product: { ...product, ...over.product },
    runtime: { page_id: "product", breakpoint: "mobile", locale: over.locale ?? "ar", audience_segments: [], ab_test_arms: {}, now: new Date("2026-12-25T00:00:00Z") },
  } as unknown as SectionRenderContext;
  const props = { ...pdp_gallery.defaultProps, look: "stage" as const, ...over.props };
  return render(<StoreBaseProvider base="">{createElement(pdp_gallery.render, { props, ctx })}</StoreBaseProvider>).container;
}

const stage = () => document.querySelector<HTMLElement>("[data-gallery-stage]")!;
const row = () => stage().firstElementChild as HTMLElement;
const seen = () => [...stage().querySelectorAll("img")].filter((img) => !img.closest(".invisible"));
const drawn = () => seen().map((img) => img.getAttribute("src"));
/** Of each, the large one, or the one of a colour's tile that stands in for it: that one says nothing. */
const sizeOf = (img: HTMLImageElement) => (img.alt === "" ? "small" : "large");
const sizes = () => seen().map(sizeOf);
/** One more photo has come down the line. */
async function comes(src: string, size: "small" | "large" = "large") {
  const img = [...stage().querySelectorAll("img")].find((el) => el.getAttribute("src") === src && !el.dataset.came && sizeOf(el) === size);
  if (!img) throw new Error(`nobody waits for the ${size} photo of ${src}`);
  img.dataset.came = "";
  for (const [key, value] of Object.entries({ complete: true, naturalWidth: 800, naturalHeight: 800 })) Object.defineProperty(img, key, { configurable: true, value });
  await act(async () => void fireEvent.load(img));
}
const pick = (colour: string | null) => act(() => useVariantStore.getState().setPreview("p-1", colour && url(colour)));
/** The end of the change on the screen. */
const covered = () => fireEvent.animationEnd(stage().querySelector(".bk-colour-wipe")!);
const pressed = () => document.querySelector('[data-gallery-thumbs] [aria-pressed="true"]')?.getAttribute("aria-label");
/** What a swipe leaves behind: the row stands at another photo. */
const swipeTo = (left: number) => {
  row().scrollLeft = left;
  fireEvent.scroll(row());
};

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(WIDTH);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(WIDTH);
  // The browser moves the row, then says so.
  Element.prototype.scrollTo = function (this: Element, to?: ScrollToOptions | number) {
    if (typeof to !== "object") return;
    this.scrollLeft = to.left ?? 0;
    this.dispatchEvent(new Event("scroll"));
  } as typeof Element.prototype.scrollTo;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  act(() => useVariantStore.setState({ selected: {}, preview: {} }));
});

describe("pdp_gallery — look stage", () => {
  it("downloads the photo on show and the one beside it, not all of them", () => {
    draw();
    expect(drawn()).toEqual([url(1), url(2)]);
  });

  it("follows a swipe, from the right in Arabic and from the left in English", () => {
    draw();
    swipeTo(-WIDTH);
    expect(pressed()).toBe("عرض الصورة 2");
    expect(drawn()).toEqual([url(1), url(2), url(3)]);
    cleanup();
    draw({ locale: "en" });
    swipeTo(2 * WIDTH);
    expect(pressed()).toBe("View image 3");
  });

  it("goes to a small photo's own photo, and one step at a time with the arrows", () => {
    draw();
    fireEvent.click(screen.getByRole("button", { name: "عرض الصورة 4" }));
    expect(row().scrollLeft).toBe(-3 * WIDTH);
    expect(pressed()).toBe("عرض الصورة 4");
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "الصورة التالية" }).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "الصورة السابقة" }));
    expect(pressed()).toBe("عرض الصورة 3");
  });

  it("leads with the photo of the colour the shopper picks, wherever the row stands", async () => {
    draw();
    swipeTo(-2 * WIDTH);
    pick("blue");
    expect(row().scrollLeft).toBe(0);
    await comes(url("blue"));
    covered();
    expect(drawn()).toEqual([url("blue"), url(1)]);
  });

  it("keeps the photo that stands there until the picked colour's has come and covers it", async () => {
    draw({ product: colours });
    pick("black");
    expect(drawn()).toEqual([url("orange")]);
    // The one its tile has loaded is there at once, the large one a moment later.
    await comes(url("black"), "small");
    expect([drawn(), sizes()]).toEqual([[url("orange"), url("black")], ["large", "small"]]);
    await comes(url("black"));
    expect([drawn(), sizes()]).toEqual([[url("orange"), url("black")], ["large", "large"]]);
    covered();
    expect(drawn()).toEqual([url("black")]);
    expect(stage().querySelector(".bk-colour-wipe, .bk-colour-out")).toBeNull();
  });

  it("shows the last of several quick picks, and goes back at once to one that has long come", async () => {
    draw({ product: colours });
    await comes(url("orange"));
    pick("black");
    pick("silver");
    await comes(url("silver"), "small");
    expect(drawn()).toEqual([url("orange"), url("silver")]);
    pick("orange");
    // Over the silver one, which was still on its way in.
    expect(drawn()).toEqual([url("silver"), url("orange")]);
    covered();
    expect(drawn()).toEqual([url("orange")]);
  });

  it("puts the picked colour in the place of another colour's photo, and the row under it neither comes nor goes", async () => {
    draw({ product: colours });
    expect(drawn()).toEqual([url("orange")]);
    pick("black");
    await comes(url("black"));
    covered();
    expect(drawn()).toEqual([url("black")]);
    expect(document.querySelector("[data-gallery-thumbs]")).toBeNull();
    cleanup();
    pick(null);
    draw({ product: { ...colours, images: [url("box")] } });
    pick("black");
    await comes(url("black"));
    covered();
    expect(drawn()).toEqual([url("black"), url("box")]);
    expect(document.querySelectorAll("[data-gallery-thumbs] button")).toHaveLength(2);
    pick("orange");
    await comes(url("orange"));
    covered();
    expect(drawn()).toEqual([url("orange"), url("box")]);
  });

  it("opens the photo on show large", () => {
    HTMLDialogElement.prototype.showModal = vi.fn();
    HTMLDialogElement.prototype.close = vi.fn();
    draw();
    swipeTo(-WIDTH);
    // The photos beside it are out of reach until they are on show.
    const zooms = [...stage().querySelectorAll('[aria-label="تكبير الصورة"]')];
    expect(zooms.map((b) => b.closest("[inert]") === null)).toEqual([false, true, false, false]);
    fireEvent.click(zooms[1]!);
    expect(document.querySelector("dialog [data-on-show] img")?.getAttribute("src")).toBe(url(2));
  });

  it("counts the photos when the small ones are off, and says nothing over a single photo", () => {
    draw({ props: { show_thumbnails: false } });
    expect(document.querySelector("[data-gallery-count]")?.textContent).toBe("1 من 4");
    cleanup();
    draw({ product: { images: [url(1)] } });
    expect(document.querySelector("[data-gallery-count], [data-gallery-thumbs]")).toBeNull();
    expect(screen.queryByRole("button", { name: "الصورة التالية" })).toBeNull();
  });

  it("says over the photo that nothing is left, also of a product sold in colours, on the side it is read from", () => {
    const sold = () => document.querySelector<HTMLElement>("[data-stage-sold]");
    draw();
    expect(sold()).toBeNull();
    cleanup();
    draw({ product: { stock_quantity: 0 } });
    expect(sold()?.textContent).toBe("نفد المخزون");
    expect(sold()?.className).toMatch(/\bright-3\b/);
    cleanup();
    draw({ product: { stock_quantity: 0 }, locale: "en" });
    expect(sold()?.className).toMatch(/\bleft-3\b/);
    cleanup();
    // Its own count is not what counts once it is sold in colours.
    draw({ product: { ...colours, stock_quantity: 0 } });
    expect(sold()).toBeNull();
    cleanup();
    draw({ product: { ...colours, variants: colours.variants.map((v) => ({ ...v, stock_quantity: 0 })) } });
    expect(sold()?.textContent).toBe("نفد المخزون");
  });

  it("only the photos one above the other become a stage; a grid or a row stays what it is, without stickers", () => {
    const grid = draw({ props: { layout: "grid" }, product: { stock_quantity: 2 } });
    expect(stage()).toBeNull();
    expect(grid.querySelectorAll("img")).toHaveLength(4);
    cleanup();
    const carousel = draw({ props: { layout: "carousel" }, product: { stock_quantity: 2 } });
    expect(stage()).toBeNull();
    expect(carousel.textContent).toBe("");
  });
});
