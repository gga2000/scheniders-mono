import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { BlocksBeacon } from "./blocks-beacon";

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

const TENANT = "f1e2d3c4-b5a6-4789-8f12-cd34ef567890";
const send = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => new Response(null, { status: 204 }));
let onView: IntersectionObserverCallback;
let watched: Element[];
let root: Root;

class Observer {
  constructor(cb: IntersectionObserverCallback) {
    onView = cb;
  }
  observe = (el: Element): void => void watched.push(el);
  unobserve = vi.fn();
  disconnect = vi.fn();
}
const see = (id: string): void => {
  const target = document.querySelector(`[data-section-id="${id}"]`);
  onView(
    [{ isIntersecting: true, target } as unknown as IntersectionObserverEntry],
    { unobserve: vi.fn() } as unknown as IntersectionObserver,
  );
};
const hide = (): void => {
  Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
  document.dispatchEvent(new Event("visibilitychange"));
};
const bodies = (): unknown[] => send.mock.calls.map(([, init]) => JSON.parse(String(init.body)));
const mount = (): void => {
  root = createRoot(document.getElementById("app") as HTMLElement);
  act(() => root.render(<BlocksBeacon tenantId={TENANT} pageId="home" blockIds={["hero", "gone", "story", "grid"]} />));
};

beforeEach(() => {
  vi.useFakeTimers();
  watched = [];
  vi.stubGlobal("IntersectionObserver", Observer);
  vi.stubGlobal("fetch", send);
  send.mockClear();
  document.body.innerHTML = `
    <div data-section-id="head" data-section-chrome="true"><a href="#x">x</a></div>
    <div data-section-id="hero"><button><i id="buy"></i></button></div>
    <div data-section-id="gone"></div>
    <div data-section-id="story"><p id="words">words</p></div>
    <div data-section-id="grid"></div>
    <div data-section-id="footer"></div>
    <div id="app"></div>`;
  // jsdom draws nothing: every block but the hidden one has a box.
  vi.spyOn(HTMLElement.prototype, "getClientRects").mockImplementation(function (this: HTMLElement) {
    return (this.dataset.sectionId === "gone" ? [] : [{}]) as unknown as DOMRectList;
  });
  mount();
});
afterEach(() => {
  act(() => root.unmount());
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it("counts the page's own blocks, the ones a fast scroll jumped over too, and one tap each", () => {
  expect(watched.map((el) => el.getAttribute("data-section-id"))).toEqual(["hero", "gone", "story", "grid"]);
  see("story");
  document.getElementById("buy")?.click();
  document.getElementById("buy")?.click();
  document.getElementById("words")?.click();
  expect(send).not.toHaveBeenCalled();
  hide();
  expect(send.mock.calls[0]?.[0]).toBe("/api/blocks");
  expect(bodies()).toEqual([{ tenant_id: TENANT, page: "home", visit: true, reached: ["hero", "story"], tapped: ["hero"] }]);
});

it("sends only what is new when the shopper comes back, and nothing twice", () => {
  see("hero");
  hide();
  hide();
  see("grid");
  act(() => root.unmount());
  expect(bodies()).toEqual([
    { tenant_id: TENANT, page: "home", visit: true, reached: ["hero"], tapped: [] },
    { tenant_id: TENANT, page: "home", visit: false, reached: ["story", "grid"], tapped: [] },
  ]);
  root = createRoot(document.createElement("div"));
});

it("counts a shopper whose app closes the page without a word, up to where they stopped", () => {
  see("hero");
  vi.advanceTimersByTime(1000);
  expect(bodies()).toEqual([{ tenant_id: TENANT, page: "home", visit: true, reached: ["hero"], tapped: [] }]);
  see("story");
  vi.advanceTimersByTime(1000);
  see("grid");
  document.getElementById("buy")?.click();
  vi.advanceTimersByTime(2000);
  // One report for all of it, and none while nothing is new.
  vi.advanceTimersByTime(60_000);
  hide();
  expect(bodies().slice(1)).toEqual([{ tenant_id: TENANT, page: "home", visit: false, reached: ["story", "grid"], tapped: ["hero"] }]);
});

it("tells what is left when the page goes away for another site", () => {
  see("hero");
  window.dispatchEvent(new Event("pagehide"));
  expect(bodies()).toEqual([{ tenant_id: TENANT, page: "home", visit: true, reached: ["hero"], tapped: [] }]);
  hide();
  expect(send).toHaveBeenCalledTimes(1);
});

it("counts nothing for a page nobody looked at: a tab left in the background", () => {
  // The browser runs the observer only once the page is on the screen.
  vi.advanceTimersByTime(60_000);
  window.dispatchEvent(new Event("pagehide"));
  act(() => root.unmount());
  expect(send).not.toHaveBeenCalled();
  root = createRoot(document.createElement("div"));
});

it("counts nothing when Fermi shows the shop in a frame: that is the merchant, not a shopper", () => {
  act(() => root.unmount());
  watched = [];
  vi.spyOn(window, "top", "get").mockReturnValue({} as Window & typeof globalThis);
  mount();
  expect(watched).toEqual([]);
  act(() => root.unmount());
  expect(send).not.toHaveBeenCalled();
  root = createRoot(document.createElement("div"));
});
