// @vitest-environment jsdom
// =====================================================================
// testimonial_cards — the rotating stage
// =====================================================================
// What only a DOM can show: that it advances on its own, that it stops
// when someone is reading it, and that it never rotates for a visitor who
// asked their system not to animate.
// =====================================================================

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { TestimonialStage } from "./testimonial_cards.client";
import type { StageItem } from "./testimonial_cards.client";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const items: StageItem[] = [
  { name_i18n: { ar: "أحمد", en: "Ahmed" }, quote_i18n: { ar: "الأول", en: "First" } },
  { name_i18n: { ar: "حازم", en: "Hazem" }, quote_i18n: { ar: "الثاني", en: "Second" } },
  { name_i18n: { ar: "نورين", en: "Noreen" }, quote_i18n: { ar: "الثالث", en: "Third" } },
];

let reduced = false;
beforeEach(() => {
  reduced = false;
  vi.stubGlobal("matchMedia", (q: string) => ({
    matches: q.includes("reduce") ? reduced : false,
    media: q,
    addEventListener() {},
    removeEventListener() {},
  }));
});

const mount = (rotateSeconds = 3) =>
  render(
    <TestimonialStage
      items={items}
      locale={"ar" as never}
      rotateSeconds={rotateSeconds}
    />,
  );

const quote = (c: HTMLElement) =>
  c.querySelector("[data-stage-quote]")?.textContent?.trim();

describe("TestimonialStage", () => {
  it("advances on its own", () => {
    vi.useFakeTimers();
    const { container } = mount(3);
    expect(quote(container)).toBe("الأول");
    act(() => void vi.advanceTimersByTime(3000));
    expect(quote(container)).toBe("الثاني");
  });

  it("wraps back to the first rather than stopping at the last", () => {
    vi.useFakeTimers();
    const { container } = mount(3);
    act(() => void vi.advanceTimersByTime(9000));
    expect(quote(container)).toBe("الأول");
  });

  it("holds still while someone is reading it", () => {
    // An auto-advancing quote that cannot be paused is unreadable to a
    // slow reader, which is the opposite of what the section is for.
    vi.useFakeTimers();
    const { container } = mount(3);
    const stage = container.querySelector("[data-testimonial-stage]")!;
    fireEvent.mouseEnter(stage);
    // 4000ms, not a whole number of cycles: 9000ms over three items is
    // exactly one full rotation, so it lands back on the first slide
    // whether the pause works or not.
    act(() => void vi.advanceTimersByTime(4000));
    expect(quote(container)).toBe("الأول");
    fireEvent.mouseLeave(stage);
    act(() => void vi.advanceTimersByTime(3000));
    expect(quote(container)).toBe("الثاني");
  });

  it("never rotates for a visitor who asked for reduced motion", () => {
    reduced = true;
    vi.useFakeTimers();
    const { container } = mount(3);
    act(() => void vi.advanceTimersByTime(30000));
    expect(quote(container)).toBe("الأول");
  });

  it("lets a shopper drive it directly", () => {
    const { container } = mount(3);
    const dots = container.querySelectorAll<HTMLButtonElement>("[data-stage-dot]");
    expect(dots).toHaveLength(3);
    fireEvent.click(dots[2]);
    expect(quote(container)).toBe("الثالث");
    fireEvent.click(container.querySelector<HTMLButtonElement>("[data-stage-next]")!);
    expect(quote(container)).toBe("الأول");
    fireEvent.click(container.querySelector<HTMLButtonElement>("[data-stage-prev]")!);
    expect(quote(container)).toBe("الثالث");
  });

  it("reads out the quote a shopper picks, and stays quiet while it turns by itself", () => {
    // Announcing every turn would cut a screen reader off every few seconds.
    vi.useFakeTimers();
    const { container } = mount(3);
    const live = () => container.querySelector("[data-stage-live]")?.getAttribute("aria-live");
    expect(live()).toBe("off");
    act(() => void vi.advanceTimersByTime(3000));
    expect(live()).toBe("off");
    fireEvent.click(container.querySelectorAll("[aria-current]")[2]);
    expect(quote(container)).toBe("الثالث");
    expect(live()).toBe("polite");
  });

  it("shows the stars a customer actually gave, and none when unknown", () => {
    // A star row on a testimony with no rating behind it is decoration.
    const rated = render(
      <TestimonialStage
        items={[{ ...items[0], rating: 5 }]}
        locale={"ar" as never}
      />,
    );
    expect(rated.container.querySelectorAll('[role="img"] svg')).toHaveLength(5);
    cleanup();
    const unrated = render(
      <TestimonialStage items={[items[0]]} locale={"ar" as never} />,
    );
    expect(unrated.container.querySelectorAll('[role="img"] svg')).toHaveLength(0);
  });

  it("names what the customer bought when that is known", () => {
    // Specificity is what makes a testimony read as real rather than written.
    const { container } = render(
      <TestimonialStage
        items={[{ ...items[0], context_i18n: { ar: "عن عطر ويفر", en: "on Wayfarer" } }]}
        locale={"ar" as never}
      />,
    );
    expect(container.querySelector("[data-stage-context]")?.textContent).toBe(
      "عن عطر ويفر",
    );
    cleanup();
    // And no empty line where a testimony has no product behind it.
    const bare = render(
      <TestimonialStage items={[items[0]]} locale={"ar" as never} />,
    );
    expect(bare.container.querySelector("[data-stage-context]")).toBeNull();
  });

  it("does not animate the dwell indicator for reduced motion", () => {
    // The fill communicates time passing. For a visitor who asked for no
    // motion it must sit still and full, not crawl quietly.
    reduced = true;
    const { container } = mount(3);
    const fill = container.querySelector<HTMLElement>("[data-stage-progress]");
    expect(fill).not.toBeNull();
    expect(fill!.style.animation || "").toBe("");
    expect(fill!.style.width).toBe("100%");
  });
});
