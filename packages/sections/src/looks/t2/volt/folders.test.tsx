// @vitest-environment jsdom
// Volt's categories as folders on a phone's home screen: what is in them, what
// a tap opens, and when the scene is left out.

import type { ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, createEvent, fireEvent, render, screen, within } from "@testing-library/react";
import type { SectionRenderContext } from "../../../_types";
import type { Product } from "../../../types";
import bento_links, { type Props } from "./bento_links";

/** The way there and back is over at once; `moves` says which parts travelled. */
let moves: Element[] = [];
let still = false;
beforeEach(() => {
  moves = [];
  still = false;
  vi.stubGlobal("matchMedia", (media: string) => ({ matches: still, media, addEventListener() {}, removeEventListener() {} }));
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.animate = function (this: Element) {
    moves.push(this);
    return { reverse() {}, finished: Promise.resolve() } as unknown as Animation;
  };
});
afterEach(() => {
  cleanup();
  Reflect.deleteProperty(Element.prototype, "animate");
  Reflect.deleteProperty(Element.prototype, "scrollIntoView");
});

const good = (id: string, over: Partial<Product> = {}): Product =>
  ({ id, slug: id, name: `منتج ${id}`, price: 25_000, image_url: `/${id}.jpg`, stock_quantity: 5, ...over }) as Product;
const PHONES = ["a", "b", "c", "d", "e", "f", "g"].map((id) => good(id));
const WATCHES = [good("w")];

function shop(over: Partial<SectionRenderContext> = {}): SectionRenderContext {
  return {
    tenant: { id: "t1", slug: "shop", business_name: "متجر" },
    products: [...PHONES, ...WATCHES],
    categories: [
      { id: "c1", name: "موبايلات", slug: "phones" },
      { id: "c2", name: "ساعات", slug: "watches" },
      { id: "c3", name: "فارغ", slug: "empty" },
    ],
    category_product_ids: { c1: PHONES.map((p) => p.id), c2: ["w"] },
    runtime: { page_id: "home", breakpoint: "mobile", locale: "ar", audience_segments: [], ab_test_arms: {}, now: new Date("2026-12-28T00:00:00Z") },
    ...over,
  } as unknown as SectionRenderContext;
}

const Section = bento_links.render as ComponentType<{ props: Props; ctx: SectionRenderContext }>;
const scene = (ctx = shop(), props: Partial<Props> = {}) => <Section props={bento_links.schema.parse({ ...bento_links.defaultProps, ...props })} ctx={ctx} />;
const folder = (name: string) => screen.getByRole("link", { name });
const press = (el: Element, how: MouseEventInit = {}) => {
  const click = createEvent.click(el, how);
  fireEvent(el, click);
  return click.defaultPrevented;
};
const shut = () => act(async () => void fireEvent.click(screen.getByRole("button", { name: "سدّ" })));

describe("folders of a phone's home screen", () => {
  it("are links to the categories that hold something, before any script runs", () => {
    const html = renderToStaticMarkup(scene());
    expect(html).toContain('href="/categories/phones"');
    expect(html).toContain('href="/categories/watches"');
    expect(html).not.toContain("/categories/empty");
    expect(html).not.toContain('role="dialog"');
  });

  it("a tap opens one on its products, and the button closes it again", async () => {
    render(scene());
    expect(press(folder("موبايلات"))).toBe(true);
    const open = within(screen.getByRole("dialog", { name: "موبايلات" }));
    // Six of the seven, each a way to its product, then the way to all of them.
    expect(open.getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual([..."abcdef"].map((id) => `/products/${id}`).concat("/categories/phones"));
    expect(open.getByRole("link", { name: /شوف الكل/ }).textContent).toContain("7");
    // The folder itself, and the pictures in it, travelled to their places.
    expect(moves.filter((el) => el.matches("[data-good]"))).toHaveLength(6);
    expect(moves.some((el) => el.matches("[data-sheet-ground]"))).toBe(true);
    await shut();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(folder("موبايلات"));
  });

  it("everything it holds is on the screen: no way to «all»", () => {
    render(scene());
    press(folder("ساعات"));
    expect(within(screen.getByRole("dialog")).queryByText(/شوف الكل/)).toBeNull();
  });

  it("opens without the way there for a shopper who asked for less movement", async () => {
    still = true;
    render(scene());
    press(folder("ساعات"));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(moves).toEqual([]);
    await shut();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("a tap that asks for a new tab is left to the browser", () => {
    render(scene());
    expect(press(folder("موبايلات"), { ctrlKey: true })).toBe(false);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("what is ready to buy comes first, and what is gone says so", () => {
    const sold = [good("a", { stock_quantity: 0 }), good("b", { image_url: null }), ...PHONES.slice(2)];
    render(scene(shop({ products: [...sold, ...WATCHES] })));
    press(folder("موبايلات"));
    expect(screen.getAllByRole("link").flatMap((el) => /^\/products\/(.*)/.exec(el.getAttribute("href") ?? "")?.[1] ?? [])).toEqual(["c", "d", "e", "f", "g", "a"]);
    expect(within(screen.getByRole("dialog")).getByText("خلص")).toBeTruthy();
  });

  it("a product and a page are plain links, a category wears the photo its owner gave it", () => {
    const items = [{ href: "/categories/phones", image_url: "https://x.example/own.jpg" }, { href: "/products/w" }, { href: "/policies/shipping", label_i18n: { ar: "التوصيل" } }];
    render(scene(shop(), { items }));
    expect(folder("موبايلات").querySelectorAll("img")).toHaveLength(1);
    expect(folder("موبايلات").querySelector("img")?.getAttribute("src")).toContain("own.jpg");
    for (const name of ["منتج w", "التوصيل"]) {
      expect(press(folder(name))).toBe(false);
      expect(screen.queryByRole("dialog")).toBeNull();
    }
    expect(press(folder("موبايلات"))).toBe(true);
  });

  it("stays out of a shop with a handful of products, unless its owner gave it a photo", () => {
    const small = shop({ products: [PHONES[0], WATCHES[0]], category_product_ids: { c1: ["a"], c2: ["w"] } });
    expect(renderToStaticMarkup(scene(small))).toBe("");
    const items = [{ href: "/categories/phones", image_url: "https://x.example/own.jpg" }, { href: "/categories/watches" }];
    expect(renderToStaticMarkup(scene(small, { items }))).toContain("/categories/watches");
  });
});

describe("the products a page reads for its folders", () => {
  const shelves = { categories: shop().categories, category_product_ids: shop().category_product_ids };
  const picks = (items: Props["items"]) => bento_links.picks?.({ items }, undefined, shelves);

  it("are the first six of every category it opens", () => {
    expect(picks([])).toEqual(["a", "b", "c", "d", "e", "f", "w"]);
    expect(picks([{ href: "/categories/watches" }, { href: "/products/x" }])).toEqual(["x", "w"]);
  });

  it("are the shop's own where the look's categories are not there", () => {
    expect(picks([{ href: "/categories/shoes" }, { href: "/categories/watches" }])).toEqual(["a", "b", "c", "d", "e", "f", "w"]);
  });
});
