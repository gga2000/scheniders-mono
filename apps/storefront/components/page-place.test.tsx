import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PagePlace } from "./page-place";

// What the browser makes of it, the top of a new page and the place on the way
// back, is tested in packages/e2e/specs/shopper-finding.spec.ts.

/** Tells the page how high the browser drew a section. */
let draw: (section: Element, height: number) => void;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(tell: (entries: { target: Element; contentRect: { height: number } }[]) => void) {
        draw = (target, height) => tell([{ target, contentRect: { height } }]);
      }
      observe = vi.fn();
      disconnect = vi.fn();
    },
  );
});

afterEach(() => vi.unstubAllGlobals());

/** Opens the page at this address: its one section, and what leaves the page again. */
function open(address: string): { section: HTMLElement; leave: () => void } {
  history.replaceState(null, "", address);
  const page = document.body.appendChild(document.createElement("div"));
  const root = createRoot(page);
  act(() =>
    root.render(
      <>
        <PagePlace />
        <div data-lazy-for="grid" style={{ containIntrinsicSize: "auto 1100px" }} />
      </>,
    ),
  );
  const section = page.querySelector<HTMLElement>("[data-lazy-for]");
  if (!section) throw new Error("the page has no section");
  return { section, leave: () => act(() => root.unmount()) };
}

const heightAt = (address: string): string => {
  const { section, leave } = open(address);
  const height = section.style.containIntrinsicSize;
  leave();
  return height;
};

describe("a page the shopper comes back to", () => {
  it("has its sections as high as they were, not as high as their kind is guessed to be", () => {
    const { section, leave } = open("/");
    expect(section.style.containIntrinsicSize).toBe("auto 1100px");
    draw(section, 640);
    leave();
    expect(heightAt("/")).toBe("auto 640px");
  });

  it("is told apart from the others: every product page has the same sections", () => {
    const { section, leave } = open("/products/rose");
    draw(section, 640);
    leave();
    expect(heightAt("/products/oud")).toBe("auto 1100px");
    expect(heightAt("/products/rose")).toBe("auto 640px");
  });

  it("does not take a section that is gone from the page for an empty one", () => {
    const { section, leave } = open("/cart");
    draw(section, 640);
    leave();
    draw(section, 0);
    expect(heightAt("/cart")).toBe("auto 640px");
  });
});
