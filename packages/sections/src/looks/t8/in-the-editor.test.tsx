// @vitest-environment jsdom
// The store editor draws a scene again in place with every change, while the
// scene keeps what was done in it: a folder left open, a note in the machine.
// None of that may speak of a product or a row that is no longer there.

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AnySectionDefinition, SectionRenderContext } from "../../_types";
import type { Product } from "../../types";
import { t8Sections } from "./sections";

const product = (name: string, i: number) => ({ id: `p${i}`, slug: `p${i}`, name, price: 10_000 * (i + 1), image_url: `/${i}.jpg`, stock_quantity: 5, reserved_quantity: 0 }) as unknown as Product;
const SHOP = ["كفر ايفون 15", "كفر ايفون 15 جلد", "كفر ايفون 13", "لابتوب للطلاب", "ThinkPad T14", "لابتوب ألعاب"].map(product);

/** The section as the editor draws it, and a way to draw it again. */
function editor(type: string) {
  const section = t8Sections.find((s) => s.type === type) as AnySectionDefinition;
  const Section = section.render;
  const scene = ({ props = {}, products = SHOP, locale = "ar" }: { props?: object; products?: Product[]; locale?: string }) => {
    const ctx = { tenant: { id: "t1", slug: "shop", name: "متجر" }, products, categories: [], runtime: { locale, now: new Date("2026-12-28T09:00:00Z") } } as unknown as SectionRenderContext;
    return <Section props={section.schema.parse({ ...(section.defaultProps as object), ...props })} ctx={ctx} />;
  };
  const drawn = render(scene({}));
  return { change: (to: Parameters<typeof scene>[0]) => drawn.rerender(scene(to)), defaults: section.defaultProps as Record<string, object[]> };
}

beforeEach(() => {
  // No movement: everything is at its end at once.
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  vi.stubGlobal("IntersectionObserver", class {
    observe() {}
    disconnect() {}
  });
  HTMLElement.prototype.setPointerCapture = () => {};
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("a change in the editor", () => {
  it("other products in the vending machine", () => {
    const { change } = editor("press_drop");
    fireEvent.click(screen.getByRole("button", { name: /^A2/ }));
    change({ props: { product_ids: ["p4"] } });
    expect(screen.getAllByRole("button", { name: /ThinkPad/ }).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /كفر/ })).toBeNull();
  });

  it("fewer notes than the one that was fed", () => {
    const { change } = editor("feed_note");
    fireEvent.click(screen.getAllByRole("button").at(-1) as HTMLElement);
    change({ props: { sums: [20_000] } });
    expect(screen.getAllByRole("button")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button"));
    expect(screen.getAllByRole("link")).toHaveLength(2);
  });

  it("covers taken out of the shop while a phone is open", () => {
    const { change } = editor("phone_match");
    fireEvent.click(screen.getByRole("button", { name: "iPhone 15" }));
    expect(screen.getAllByRole("link", { name: /كفر/ })).toHaveLength(2);
    change({ products: SHOP.slice(2) });
    expect(screen.queryAllByRole("link", { name: /كفر/ })).toHaveLength(0);
    // A phone nobody names any more: back to all of them.
    change({ products: SHOP.slice(2), props: { phone_models: [] } });
    expect(screen.getByRole("button", { name: "iPhone 13" })).toBeTruthy();
  });

  it("other laptops in the folder that is open, and then no such folder", () => {
    const { change } = editor("laptop_open");
    fireEvent.click(screen.getByRole("button", { name: "ألعاب" }));
    change({ products: [...SHOP.slice(0, 5), product("لابتوب ألعاب RTX", 9)] });
    expect(screen.getByRole("dialog").textContent).toContain("RTX");
    change({ products: SHOP.slice(0, 5) });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("the cover the phone wears is taken away", () => {
    const { change, defaults } = editor("cover_spin");
    fireEvent.click(screen.getByRole("button", { name: "جلد" }));
    expect(screen.getByRole("slider").getAttribute("aria-valuetext")).toBe("جلد");
    act(() => change({ props: { covers: defaults.covers.slice(0, 4) } }));
    expect(screen.getByRole("slider").getAttribute("aria-valuetext")).toBe("منفوخ");
    expect(screen.getAllByRole("button", { pressed: true })).toHaveLength(1);
  });

  it("the page in a language that reads the other way: the lever lies on the other side", () => {
    const { change } = editor("power_back");
    const lies = () => document.querySelector<HTMLElement>(".fuse-lever")?.style.transform;
    expect(lies()).toBe("rotate(47deg)");
    change({ locale: "en" });
    expect(lies()).toBe("rotate(-47deg)");
    const lever = screen.getByRole("switch");
    fireEvent.click(lever, { detail: 0 });
    expect(lever.getAttribute("aria-checked")).toBe("true");
    expect(lies()).toBe("rotate(47.00deg)");
  });
});
