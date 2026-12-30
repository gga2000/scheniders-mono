// @vitest-environment jsdom
// Poster titles: how a sentence is cut into lines, and which lines need room.

import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { boxLines, Poster, posterLines } from "./fit";

afterEach(cleanup);

const poster = (text: string, perLine = 11) => {
  const { container } = render(<Poster text={text} perLine={perLine} />);
  const box = container.firstElementChild as HTMLElement;
  return { box, lines: [...box.querySelectorAll<HTMLElement>(".fit")] };
};

describe("posterLines", () => {
  it("cuts a sentence where its lines come out about as long as each other", () => {
    expect(posterLines("طلبك بالطريق", 11)).toEqual(["طلبك بالطريق"]);
    expect(posterLines("تم التسليم. شكراً!", 11)).toEqual(["تم التسليم.", "شكراً!"]);
    expect(posterLines("Waiting for your confirmation", 11)).toEqual(["Waiting", "for your", "confirmation"]);
  });

  it("never makes more lines than words, or than it may", () => {
    expect(posterLines("اكسسوارات", 3)).toEqual(["اكسسوارات"]);
    expect(posterLines("قميص قطن أبيض واسع بأكمام طويلة", 4, 2)).toHaveLength(2);
    expect(posterLines("  ", 11)).toEqual([]);
  });
});

describe("boxLines", () => {
  it("cuts a sentence the more often, the higher the box is for its width", () => {
    expect(boxLines("ما كدرنا نوصلك", 5)).toEqual(["ما كدرنا نوصلك"]);
    expect(boxLines("ما كدرنا نوصلك", 1.6)).toEqual(["ما كدرنا", "نوصلك"]);
    expect(boxLines("The courier is on the way to collect it", 1.6)).toHaveLength(3);
  });

  it("never breaks a word, and takes what has no words", () => {
    expect(boxLines("اكسسوارات", 0.5)).toEqual(["اكسسوارات"]);
    expect(boxLines("  ", 1.6)).toEqual([]);
  });
});

describe("Poster", () => {
  it("reads as one sentence", () => {
    expect(poster("تم التسليم. شكراً!").box.textContent).toBe("تم التسليم. شكراً!");
  });

  it("gives a line with marks over its letters room, only under another line", () => {
    const [first, second] = poster("تم التسليم. شكراً!").lines;
    expect(first?.classList.contains("fit-marked")).toBe(false);
    expect(second?.classList.contains("fit-marked")).toBe(true);
    cleanup();
    expect(poster("شكراً").lines[0]?.classList.contains("fit-marked")).toBe(false);
    cleanup();
    expect(poster("سەبەتەکەت بەتاڵە", 8).lines[1]?.classList.contains("fit-marked")).toBe(true);
  });

  it("takes its lines from the shape of the box when it knows it", () => {
    const { container } = render(<Poster text="ما كدرنا نوصلك" perLine={99} shape={1.6} />);
    expect(container.querySelectorAll(".fit")).toHaveLength(2);
    expect(container.textContent).toBe("ما كدرنا نوصلك");
  });

  it("says when its last line has letters that stand under it", () => {
    expect(poster("بنطلون جينز").box.hasAttribute("data-hangs")).toBe(true);
    expect(poster("قماش").box.hasAttribute("data-hangs")).toBe(false);
  });
});
