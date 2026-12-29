// @vitest-environment jsdom
// =====================================================================
// pdp_gallery — look "stage": the photo, as large as the screen
// =====================================================================
// What the shopper's hands do with it. The screen here is 400 by 800 with a
// square photo in its middle, and nothing takes time: jsdom has no animations,
// as on a phone whose owner asked for less movement.
// =====================================================================

import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { SectionRenderContext } from "./_types";
import { fixtureTenant } from "./_pdp-fixtures";
import { StoreBaseProvider } from "./helpers/store-context";
import pdp_gallery from "./pdp_gallery";
import type { Product } from "./types";

const [WIDTH, HEIGHT] = [400, 800];
const url = (n: number) => `https://cdn.example.com/p${n}.jpg`;

let clock = 0;

function draw(locale: "ar" | "en" = "ar", images = [1, 2, 3].map(url)) {
  const product = {
    id: "p-1",
    name: "سماعة",
    price: 35000,
    stock_quantity: 9,
    reserved_quantity: 0,
    is_archived: false,
    images,
  } as Product;
  const ctx = {
    tenant: fixtureTenant,
    products: [],
    categories: [],
    product,
    runtime: { page_id: "product", breakpoint: "mobile", locale, audience_segments: [], ab_test_arms: {}, now: new Date("2026-12-28T00:00:00Z") },
  } as unknown as SectionRenderContext;
  const props = { ...pdp_gallery.defaultProps, look: "stage" as const };
  render(<StoreBaseProvider base="">{createElement(pdp_gallery.render, { props, ctx })}</StoreBaseProvider>);
}

const view = () => document.querySelector<HTMLDialogElement>("[data-gallery-large]");
const photo = () => document.querySelector<HTMLElement>("[data-on-show]>[data-large-photo]")!;
const file = () => photo().querySelector("img")?.getAttribute("src");
/** How the photo lies: how much larger than whole, and how far its corner is from its own place. */
const lies = () => {
  const [x, y, k] = (photo().style.transform.match(/-?[\d.]+/g) ?? [0, 0, 1]).map(Number);
  return { x, y, k };
};
const places = () => [...document.querySelectorAll<HTMLElement>("[data-gallery-stage] [data-photo-frame]")].map((frame) => frame.style.visibility);
const onStage = () => document.querySelector('[data-gallery-thumbs] [aria-pressed="true"]')?.getAttribute("aria-label");

type Way = [x: number, y: number][];
/** Fingers come down one after the other, each goes its way in the same steps, and they leave. */
function fingers(ways: Way[], ms = 400, pointerType = "touch") {
  const at = (id: number, step: number) => {
    const [clientX = 0, clientY = 0] = ways[id]?.[step] ?? [];
    return { pointerId: id + 1, pointerType, clientX, clientY, button: 0 };
  };
  const steps = ways[0]?.length ?? 0;
  ways.forEach((_, id) => fireEvent.pointerDown(photo(), at(id, 0)));
  for (let step = 1; step < steps; step++) {
    clock += ms / (steps - 1);
    ways.forEach((_, id) => fireEvent.pointerMove(photo(), at(id, step)));
  }
  ways.forEach((_, id) => fireEvent.pointerUp(photo(), at(id, steps - 1)));
}
const tap = (x: number, y: number, pointerType?: string) => {
  clock += 1000;
  fingers([[[x, y]]], 0, pointerType);
};
const drag = (...way: Way) => {
  clock += 1000;
  fingers([way]);
};
const open = () => fireEvent.click(document.querySelector('[data-gallery-stage] :not([inert])>[aria-label="تكبير الصورة"], [data-gallery-stage] :not([inert])>[aria-label="Zoom image"]')!);

beforeEach(() => {
  clock = 0;
  vi.spyOn(Event.prototype, "timeStamp", "get").mockImplementation(() => clock);
  for (const [name, size] of [["clientWidth", WIDTH], ["clientHeight", HEIGHT], ["offsetWidth", WIDTH], ["offsetHeight", WIDTH]] as const) {
    vi.spyOn(HTMLElement.prototype, name, "get").mockReturnValue(size);
  }
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    if (!this.matches("[data-large-photo]")) return new DOMRect(0, 0, WIDTH, HEIGHT);
    const [x = 0, y = 0, k = 1] = (this.style.transform.match(/-?[\d.]+/g) ?? []).map(Number);
    return new DOMRect(x, (HEIGHT - WIDTH) / 2 + y, WIDTH * k, WIDTH * k);
  });
  Element.prototype.setPointerCapture = () => {};
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true;
    this.querySelector("button")?.focus();
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.open = false;
  };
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
});

describe("the photo, as large as the screen", () => {
  it("lifts the whole photo off the page, which holds still under it", () => {
    draw();
    open();
    expect([view()?.open, file(), lies()]).toEqual([true, url(1), { x: 0, y: 0, k: 1 }]);
    expect(view()?.getAttribute("aria-label")).toBe("صورة مكبّرة لـ سماعة");
    expect(places()[0]).toBe("hidden");
    expect(document.documentElement.style.overflow).toBe("hidden");
  });

  it("comes nearer to what a tap points at, and shows the whole photo again with the next one", () => {
    draw();
    open();
    // The photo's middle left: its left edge stays at the screen's.
    tap(0, 400);
    expect(lies()).toEqual({ x: 0, y: -300, k: 2.5 });
    tap(200, 400);
    expect(lies()).toEqual({ x: 0, y: 0, k: 1 });
  });

  it("takes two taps in a hurry for one", () => {
    draw();
    open();
    tap(200, 400);
    clock += 200;
    fingers([[[200, 400]]]);
    expect(lies().k).toBe(2.5);
  });

  it("looks around with one finger, no further than the photo's edges", () => {
    draw();
    open();
    tap(200, 400);
    expect(lies()).toEqual({ x: -300, y: -300, k: 2.5 });
    drag([200, 400], [190, 400], [90, 380], [90, 380]);
    expect(lies()).toEqual({ x: -400, y: -320, k: 2.5 });
    drag([200, 400], [190, 400], [-900, 400], [-900, 400]);
    expect(lies().x).toBe(WIDTH - WIDTH * 2.5);
  });

  it("comes as near as two fingers ask, up to four times, and back to the whole photo", () => {
    draw();
    open();
    const apart = (gap: number): [Way[number], Way[number]] => [[200 - gap, 400], [200 + gap, 400]];
    const pinch = (from: number, to: number) => {
      clock += 1000;
      fingers([0, 1].map((i) => [from, (from + to) / 2, to].map((gap) => apart(gap)[i]!)));
    };
    pinch(40, 80);
    expect(lies().k).toBeCloseTo(2);
    pinch(40, 190);
    expect(lies().k).toBe(4);
    pinch(190, 20);
    expect(lies()).toEqual({ x: 0, y: 0, k: 1 });
  });

  it("asks for a sharper file only once the shopper looks closely", () => {
    // One the store's own image server can make smaller.
    draw("ar", ["/p1.jpg"]);
    open();
    const sizes = () => photo().querySelector("[alt='سماعة']")?.getAttribute("sizes");
    const asked = sizes();
    // The file the page has shown already.
    expect(asked).toBe(document.querySelector("[data-gallery-stage] img")?.getAttribute("sizes"));
    tap(200, 400);
    expect(sizes()).toBe("2048px");
    tap(200, 400);
    expect(sizes()).toBe(asked);
  });

  it.each([
    ["ar", 150, "عرض الصورة 2"],
    ["en", -150, "View image 2"],
  ] as const)("turns to the next photo with a pull to the reader's side, and the page turns along (%s)", (locale, way, next) => {
    draw(locale);
    open();
    drag([200, 400], [200 + way / 5, 400], [200 + way, 400], [200 + way, 400]);
    expect([file(), onStage()]).toEqual([url(2), next]);
    expect(screen.getAllByText(locale === "ar" ? "2 من 3" : "2 of 3")).toHaveLength(1);
    // Its place is empty now, and the first one's is not.
    expect(places().slice(0, 2)).toEqual(["", "hidden"]);
    drag([200, 400], [200 - way / 5, 400], [200 - way, 400], [200 - way, 400]);
    expect(file()).toBe(url(1));
    // There is none before the first.
    drag([200, 400], [200 - way / 5, 400], [200 - way, 400], [200 - way, 400]);
    expect(file()).toBe(url(1));
  });

  it("turns with the arrows too, which know where the row ends", () => {
    draw();
    open();
    const next = () => view()!.querySelector<HTMLButtonElement>('[aria-label="الصورة التالية"]')!;
    fireEvent.click(next());
    fireEvent.click(next());
    expect([file(), next().disabled]).toEqual([url(3), true]);
  });

  it("goes back into its place on the page with a pull down, and stays with a short one", () => {
    draw();
    open();
    drag([200, 400], [200, 420], [200, 460], [200, 460]);
    expect([view()?.open, lies()]).toEqual([true, { x: 0, y: 0, k: 1 }]);
    drag([200, 400], [200, 420], [200, 560], [200, 560]);
    expect(view()).toBeNull();
    expect(places()[0]).toBe("");
    expect(document.documentElement.style.overflow).toBe("");
  });

  it("stays when the finger changes its mind and comes back", () => {
    draw();
    open();
    clock += 1000;
    fingers([[[200, 400], [200, 420], [200, 640], [200, 520]]], 90);
    expect(view()?.open).toBe(true);
  });

  it.each([
    ["the button", () => fireEvent.click(screen.getByRole("button", { name: "إغلاق" }))],
    ["a tap beside the photo", () => tap(200, 100)],
    ["the phone's own way back", () => fireEvent(view()!, new Event("cancel", { cancelable: true }))],
  ])("goes back with %s", (_, close) => {
    draw();
    open();
    close();
    expect(view()).toBeNull();
  });

  it("gives the focus to the photo that stands on the page now, not to one that turned out of sight", () => {
    draw();
    const [first, second] = document.querySelectorAll<HTMLButtonElement>('[data-gallery-stage] [aria-label="تكبير الصورة"]');
    first!.focus();
    open();
    fireEvent.click(view()!.querySelector('[aria-label="الصورة التالية"]')!);
    fireEvent.click(screen.getByRole("button", { name: "إغلاق" }));
    expect(document.activeElement).toBe(second);
  });

  it("lets a mouse look around by moving, and a single photo has nothing to turn to", () => {
    draw("ar", [url(1)]);
    open();
    expect(view()?.querySelector("[aria-live]")).toBeNull();
    tap(400, 400, "mouse");
    expect(lies()).toEqual({ x: -600, y: -300, k: 2.5 });
    act(() => void fireEvent.pointerMove(photo(), { pointerId: 1, pointerType: "mouse", clientX: 0, clientY: 400 }));
    expect(lies()).toEqual({ x: 0, y: -300, k: 2.5 });
  });
});
