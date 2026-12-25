import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RuntimeContext } from "@scheniders/shared";
import type { SectionRenderContext } from "@scheniders/sections";
import { PreviewSectionPictures } from "./preview-section-pictures";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("@scheniders/sections", () => ({
  RenderSection: ({ instance, runtime, renderCtx }: { instance: { type: string }; runtime: RuntimeContext; renderCtx: { product?: { id: string } } }) => {
    if (instance.type === "broken") throw new Error("no sample for this one");
    return <p>{[instance.type, runtime.page_id, renderCtx.product?.id ?? "no product"].join(" ")}</p>;
  },
}));

const EDITOR = "http://localhost:3000";
const real = window.parent;
const post = vi.fn();
const spot = { x: 0, y: 0, w: 300, h: 225 };
const item = (id: string, page = "home", more: object = {}) => ({
  id,
  page,
  section: { id: `picture-${id}`, type: id, enabled: true, base: {} },
  ...spot,
  ...more,
});
let root: Root;
let host: HTMLElement;

const ask = (items: object[], origin = EDITOR): void =>
  act(() => {
    window.dispatchEvent(
      new MessageEvent("message", { origin, data: { source: "schn-editor", type: "section_pictures", items } }),
    );
  });
const wait = (ms: number): void => act(() => void vi.advanceTimersByTime(ms));
const drawn = (): string[] => Array.from(host.querySelectorAll("[data-section-picture]"), (el) => el.textContent ?? "");

describe("PreviewSectionPictures", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe(): void {}
        disconnect(): void {}
      },
    );
    vi.spyOn(document, "referrer", "get").mockReturnValue(`${EDITOR}/`);
    Object.defineProperty(window, "parent", { configurable: true, value: { postMessage: post } });
    host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    act(() =>
      root.render(
        <PreviewSectionPictures
          runtime={{ page_id: "home", locale: "ar" } as RuntimeContext}
          renderCtx={{ product: { id: "perfume" }, products: [] } as unknown as SectionRenderContext}
          samples={[]}
        />,
      ),
    );
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    Object.defineProperty(window, "parent", { configurable: true, value: real });
  });

  it("draws each section for its page, and only a product's page has a product", () => {
    expect(post).toHaveBeenCalledWith({ source: "schn-preview", type: "pictures_ready" }, EDITOR);
    ask([item("evil")], "https://evil.test");
    ask([item("hero"), item("gallery", "product", { faint_on: "rgb(255, 255, 255)" })]);
    wait(100);
    expect(drawn()).toEqual(["hero home no product", "gallery product perfume"]);
    const [hero, gallery] = host.querySelectorAll<HTMLElement>("[data-section-picture]");
    expect(hero.style.background).toBe("");
    expect(gallery.style.background).toBe("rgb(255, 255, 255)");
  });

  it("moves the pictures that stay at once, and adds the new ones a few at a time", () => {
    ask(["a", "b"].map((id) => item(id)));
    wait(100);
    ask([item("b", "home", { x: 40 }), ...["c", "d", "e", "f"].map((id) => item(id))]);
    expect(drawn()).toHaveLength(1);
    expect(host.querySelector<HTMLElement>('[data-section-picture="b"]')?.style.transform).toContain("translate(40px, 0px)");
    wait(60);
    expect(drawn()).toHaveLength(4);
    wait(60);
    expect(drawn()).toHaveLength(5);
  });

  it("draws in whole pixels and still ends exactly where the card does", () => {
    ask([item("hero", "home", { x: 5.2, w: 119.6, h: 90.4 })]);
    wait(100);
    const { width, height, transform } = host.querySelector<HTMLElement>("[data-section-picture]")!.style;
    expect([width, height]).toEqual(["120px", "90px"]);
    expect(transform).toBe(`translate(5.2px, 0px) scale(${119.6 / 120}, ${90.4 / 90})`);
  });

  it("leaves out only the section that cannot be drawn", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    ask([item("broken"), item("hero")]);
    wait(100);
    expect(drawn()).toEqual(["", "hero home no product"]);
  });
});
