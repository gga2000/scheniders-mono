// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ScrollingToolbar } from "./scrolling-toolbar";

/*
 * The browser says when the bars cross their lines; here a stand-in observer
 * does. Each mark is known by its order: the list's start is watched first,
 * the bar's start second.
 */
type Cross = (inView: boolean) => void;
let crossings: Cross[] = [];
class StandInObserver {
  constructor(private readonly tell: (entries: Array<{ isIntersecting: boolean }>) => void) {}
  observe() {
    crossings.push((isIntersecting) => this.tell([{ isIntersecting }]));
  }
  disconnect() {}
}
const listInView: Cross = (inView) => act(() => crossings[0](inView));
const barInView: Cross = (inView) => act(() => crossings[1](inView));
const scrollBy = vi.fn();

beforeEach(() => {
  crossings = [];
  vi.stubGlobal("IntersectionObserver", StandInObserver);
  vi.stubGlobal("scrollBy", scrollBy);
  scrollBy.mockClear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const bar = (listKey = "all") => (
  <ScrollingToolbar
    listKey={listKey}
    full={(onThin) => (
      <div>
        <input type="text" aria-label="full search" defaultValue="kut" />
        <button onClick={onThin}>{onThin ? "Back to thin" : "Collapse"}</button>
      </div>
    )}
    thin={(onFull) => (
      <div>
        <input type="text" aria-label="thin search" defaultValue="kut" />
        <button onClick={onFull}>Full toolbar</button>
      </div>
    )}
  />
);
const thin = () => screen.queryByLabelText("thin search");
const box = (name: string) => screen.getByLabelText(name) as HTMLInputElement;

describe("ScrollingToolbar", () => {
  it("shows the thin bar only once the full one is scrolled away", () => {
    render(bar());
    expect(thin()).toBeNull();
    listInView(false);
    expect(thin()).not.toBeNull();
    listInView(true);
    expect(thin()).toBeNull();
  });

  it("brings the full bar back over the list, folds it again, and lets it go at the top", () => {
    render(bar());
    listInView(false);
    fireEvent.click(screen.getByText("Full toolbar"));
    expect(thin()).toBeNull();
    fireEvent.click(screen.getByText("Back to thin"));
    expect(thin()).not.toBeNull();

    fireEvent.click(screen.getByText("Full toolbar"));
    listInView(true);
    barInView(true);
    expect(screen.getByText("Collapse")).toBeTruthy();
    // Scrolled down once more, it starts thin again.
    listInView(false);
    expect(thin()).not.toBeNull();
  });

  it("carries the typing from one search to the other, caret and all", () => {
    render(bar());
    box("full search").focus();
    box("full search").setSelectionRange(2, 2);
    listInView(false);
    expect(document.activeElement).toBe(box("thin search"));
    expect(box("thin search").selectionStart).toBe(2);
    listInView(true);
    expect(document.activeElement).toBe(box("full search"));
  });

  it("takes no focus when the person is not in the search", () => {
    render(bar());
    listInView(false);
    expect(document.activeElement).toBe(document.body);
  });

  it("goes to the start of a new list only while scrolled", () => {
    const { rerender } = render(bar("all"));
    rerender(bar("kut"));
    expect(scrollBy).not.toHaveBeenCalled();
    listInView(false);
    rerender(bar("kut perfumes"));
    expect(scrollBy).toHaveBeenCalledOnce();
    rerender(bar("kut perfumes"));
    expect(scrollBy).toHaveBeenCalledOnce();
  });
});
