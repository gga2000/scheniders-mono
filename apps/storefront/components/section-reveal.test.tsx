import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SectionReveal } from "./section-reveal";

// A section still waiting to be revealed is see-through and moved, and what
// it pins to the screen would be both. So the reveal leaves alone every
// section that pins something: the bars, a product page's buy bar and the
// sticky header.

vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

let root: Root;

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
  document.body.innerHTML = `
    <div class="schn-section" id="hero"><a href="#menu">المنيو</a><a href="/products">المنتجات</a></div>
    <div class="schn-section" id="story"></div>
    <div class="schn-section" id="food"><h2 id="menu">المنيو</h2></div>
    <div class="schn-section" id="buy" data-section-pinned-part="true"></div>
    <div class="schn-section" id="bar" data-section-overlay="true"></div>
    <div class="schn-section" id="find" data-section-chrome="true"></div>
    <div id="app"></div>`;
  // Only the hero is on the first screen.
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    return { top: this.id === "hero" ? 0 : 5000 } as DOMRect;
  });
  root = createRoot(document.getElementById("app") as HTMLElement);
  act(() => root.render(<SectionReveal />));
});

afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("holds back only the sections below the first screen that pin nothing", () => {
  const waiting = Array.from(document.querySelectorAll(".reveal-init"), (el) => el.id);
  expect(waiting).toEqual(["story", "food"]);
  expect(document.getElementById("hero")?.className).toContain("reveal-in");
});

it("knows the section a link on the page jumps to, which waits in its own place", () => {
  const targets = Array.from(document.querySelectorAll("[data-section-jump-target]"), (el) => el.id);
  expect(targets).toEqual(["food"]);
});
