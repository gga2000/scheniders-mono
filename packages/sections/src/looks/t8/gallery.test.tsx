// @vitest-environment jsdom
// A product may have more photos than a frame has small places. Each photo
// has to be in reach of a press: a mouse cannot swipe.

import type { ComponentType } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SlotFrame } from "./dugma/slot_frame.client";
import { BatteryFrame } from "./fuse/battery_frame.client";
import { placesOf, type FrameProps } from "./gallery";
import { PlayerFrame } from "./sammia/player_frame.client";
import { WindowFrame } from "./shasha/window_frame.client";
import { CaseFrame } from "./takka/case_frame.client";

const FRAMES: [string, ComponentType<FrameProps>][] = [["case", CaseFrame], ["window", WindowFrame], ["player", PlayerFrame], ["battery", BatteryFrame], ["slot", SlotFrame]];
const WIDE = 100;

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(WIDE);
  // The browser's own scrolling, done at once.
  HTMLElement.prototype.scrollBy = () => {};
  HTMLElement.prototype.scrollTo = function (this: HTMLElement, to?: ScrollToOptions | number) {
    if (typeof to === "object") this.scrollLeft = to.left ?? 0;
    fireEvent.scroll(this);
  };
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function draw(Frame: ComponentType<FrameProps>, photos: number, locale: "ar" | "en" = "ar") {
  return render(<Frame productId="p" name="كفر" photos={Array.from({ length: photos }, (_, i) => `/${i}.webp`)} variantPhotos={{}} clip={undefined} price="25,000" locale={locale} />).container;
}
const places = () => screen.queryAllByRole("button");
/** The photo a frame says is on show; there may only be one. */
const shown = () => places().filter((b) => b.getAttribute("aria-current") === "true").map((b) => Number(b.getAttribute("aria-label")?.match(/\d+/)?.[0]));

describe("the small photos of a frame", () => {
  it.each(FRAMES)("%s: every one of twelve photos can be pressed", (_name, Frame) => {
    draw(Frame, 12);
    const seen = new Set(shown());
    const press = (button: HTMLElement) => {
      fireEvent.click(button);
      expect(shown()).toHaveLength(1);
      seen.add(shown()[0]);
    };
    for (let i = 0; i < places().length; i++) press(places()[i]);
    for (let i = 0; i < 12; i++) press(places()[places().length - 1]);
    expect([...seen].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it.each(FRAMES)("%s: three photos have three places, one photo none", (_name, Frame) => {
    draw(Frame, 3, "en");
    expect(places().map((b) => b.getAttribute("aria-label"))).toEqual(["Photo 1", "Photo 2", "Photo 3"]);
    fireEvent.click(places()[2]);
    expect(shown()).toEqual([3]);
    cleanup();
    draw(Frame, 1);
    expect(places()).toEqual([]);
  });

  it("the player's line never runs past its end", () => {
    const line = () => Number.parseFloat(document.querySelector<HTMLElement>("span[style*=width]")?.style.width ?? "");
    draw(PlayerFrame, 12);
    fireEvent.click(places()[11]);
    expect(line()).toBeGreaterThan(90);
    expect(line()).toBeLessThan(100);
  });
});

describe("the last place", () => {
  const at = (now: number) => placesOf({ list: Array.from({ length: 6 }, String), at: now, go: () => {} }, 4);

  it("stands for the rest, and says how many wait behind it", () => {
    expect(at(0).map((p) => [p.photo, p.on, p.more])).toEqual([[0, true, 0], [1, false, 0], [2, false, 0], [3, false, 2]]);
    expect(at(4)[3]).toMatchObject({ photo: 4, on: true, more: 1 });
    expect(at(5)[3]).toMatchObject({ photo: 5, on: true, more: 0 });
  });
});
