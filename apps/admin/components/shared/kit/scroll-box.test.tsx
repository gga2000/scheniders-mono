// @vitest-environment jsdom
// A list cut by its card's edge must never look like the end of the list.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConsoleLangProvider } from "@/lib/console-lang";
import { ScrollBox } from "./scroll-box";

const ROW = 40;
let scrolled = 0;

beforeEach(() => {
  scrolled = 0;
  window.matchMedia = vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() });
  // jsdom lays nothing out: rows of 40 px, one after the other, in a box 100 px high.
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    if (this.tagName !== "LI") return new DOMRect(0, 0, 300, 100);
    return new DOMRect(0, [...(this.parentElement?.children ?? [])].indexOf(this) * ROW - scrolled, 300, ROW);
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const list = (rows: number) =>
  render(
    <ConsoleLangProvider lang="en">
      <ScrollBox>
        <ul>
          {Array.from({ length: rows }, (_, i) => (
            <li key={i}>Shop {i + 1}</li>
          ))}
        </ul>
      </ScrollBox>
    </ConsoleLangProvider>,
  ).container;
const scroller = (box: HTMLElement) => {
  const el = box.querySelector<HTMLElement>(".overflow-y-auto");
  if (!el) throw new Error("no scrolling box");
  return el;
};

describe("a list that scrolls inside its card", () => {
  it("counts the rows hidden under its edge, and fades the last one", () => {
    const box = list(6);
    expect(screen.getByRole("button").textContent).toBe("3 more below");
    expect(scroller(box).className).toContain("mask-image");
  });

  it("says nothing when every row can be seen", () => {
    const box = list(2);
    expect(screen.queryByRole("button")).toBeNull();
    expect(scroller(box).className).not.toContain("mask-image");
  });

  it("goes down most of a screen when pressed, and stops counting at the end", () => {
    const box = scroller(list(6));
    Object.defineProperty(box, "clientHeight", { value: 100 });
    box.scrollBy = vi.fn();
    fireEvent.click(screen.getByRole("button"));
    expect(box.scrollBy).toHaveBeenCalledWith({ top: 80, behavior: "auto" });
    scrolled = 140;
    act(() => void fireEvent.scroll(box));
    expect(screen.queryByRole("button")).toBeNull();
  });
});
