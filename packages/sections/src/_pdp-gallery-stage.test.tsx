// @vitest-environment jsdom
// =====================================================================
// pdp_gallery — look "stage"
// =====================================================================
// One frame the photos slide through. The row is the browser's own scroller,
// so the photo on show is read from where it stands, and only that photo and
// its neighbours are downloaded.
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
const drawn = () => [...stage().querySelectorAll("img")].map((img) => img.getAttribute("src"));
const pressed = () => document.querySelector('[data-gallery-thumbs] [aria-pressed="true"]')?.getAttribute("aria-label");
/** What a swipe leaves behind: the row stands at another photo. */
const swipeTo = (left: number) => {
  row().scrollLeft = left;
  fireEvent.scroll(row());
};

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(WIDTH);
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

  it("leads with the photo of the colour the shopper picks", () => {
    draw();
    swipeTo(-2 * WIDTH);
    act(() => useVariantStore.getState().setPreview("p-1", url("blue")));
    expect(row().scrollLeft).toBe(0);
    expect(drawn()).toEqual([url("blue"), url(1)]);
  });

  it("puts the picked colour in the place of another colour's photo, and the row under it neither comes nor goes", () => {
    const colours = { variants: ["orange", "black"].map((c) => ({ id: c, product_id: "p-1", name: c, price: 1, stock_quantity: 1, image_url: url(c) })) };
    const pick = (c: string) => act(() => useVariantStore.getState().setPreview("p-1", url(c)));
    draw({ product: { ...colours, image_url: url("orange"), images: [] } });
    expect(drawn()).toEqual([url("orange")]);
    pick("black");
    expect(drawn()).toEqual([url("black")]);
    expect(document.querySelector("[data-gallery-thumbs]")).toBeNull();
    cleanup();
    draw({ product: { ...colours, image_url: url("orange"), images: [url("box")] } });
    pick("black");
    expect(drawn()).toEqual([url("black"), url("box")]);
    expect(document.querySelectorAll("[data-gallery-thumbs] button")).toHaveLength(2);
    pick("orange");
    expect(drawn()).toEqual([url("orange"), url("box")]);
  });

  it("opens the photo on show large", () => {
    HTMLDialogElement.prototype.showModal = vi.fn();
    draw();
    swipeTo(-WIDTH);
    // The photos beside it are out of reach until they are on show.
    const zooms = [...stage().querySelectorAll('[aria-label="تكبير الصورة"]')];
    expect(zooms.map((b) => b.closest("[inert]") === null)).toEqual([false, true, false, false]);
    fireEvent.click(zooms[1]!);
    expect(document.querySelector("dialog img")?.getAttribute("src")).toBe(url(2));
  });

  it("counts the photos when the small ones are off, and says nothing over a single photo", () => {
    draw({ props: { show_thumbnails: false } });
    expect(document.querySelector("[data-gallery-count]")?.textContent).toBe("1 من 4");
    cleanup();
    draw({ product: { images: [url(1)] } });
    expect(document.querySelector("[data-gallery-count], [data-gallery-thumbs]")).toBeNull();
    expect(screen.queryByRole("button", { name: "الصورة التالية" })).toBeNull();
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
