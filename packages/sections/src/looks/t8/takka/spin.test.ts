// @vitest-environment jsdom
import type { PointerEvent } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeSpin } from "./spin";

/** A finger at `clientX`, begun on the phone unless `target` says otherwise. */
const at = (clientX: number, target = '<i role="slider"></i>', buttons = 1) => {
  document.body.innerHTML = target;
  return { clientX, buttons, pointerId: 1, target: document.body.firstElementChild, currentTarget: { setPointerCapture: () => {} } } as unknown as PointerEvent<HTMLElement>;
};
const SAMPLE = "<button></button>";

let still = false;
beforeEach(() => {
  still = false;
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "requestAnimationFrame", "cancelAnimationFrame", "performance"] });
  vi.stubGlobal("matchMedia", () => ({ matches: still }));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function phone(covers = 5) {
  const seen = { angle: 0, worn: [] as number[] };
  const spin = makeSpin(() => covers, (angle) => (seen.angle = angle), (cover) => seen.worn.push(cover));
  return { spin, seen };
}

describe("turning the phone", () => {
  it("a tap turns it once and brings the next cover", () => {
    const { spin, seen } = phone();
    spin.onPointerDown(at(100));
    spin.onPointerUp();
    vi.advanceTimersByTime(4000);
    expect(seen).toEqual({ angle: 360, worn: [1] });
  });

  it("a tap on the sample it wears turns it once and brings it back the same", () => {
    const { spin, seen } = phone();
    spin.wear(0);
    vi.advanceTimersByTime(4000);
    expect(seen).toEqual({ angle: 360, worn: [0] });
  });

  it("two quick taps on a sample are one turn", () => {
    const { spin, seen } = phone();
    spin.wear(3);
    while (seen.worn.length === 0) vi.advanceTimersByTime(16);
    spin.wear(3);
    vi.advanceTimersByTime(4000);
    expect(seen).toEqual({ angle: 360, worn: [3] });
  });

  it("goes back to its first cover when the one it wears is taken away", () => {
    let covers = 5;
    const worn: number[] = [];
    const spin = makeSpin(() => covers, () => {}, (cover) => worn.push(cover));
    spin.wear(4);
    vi.advanceTimersByTime(4000);
    covers = 4;
    spin.refresh();
    expect(worn).toEqual([4, 0]);
  });

  it("keeps its cover when the page takes the finger to scroll", () => {
    const { spin, seen } = phone();
    spin.onPointerDown(at(100));
    spin.onPointerCancel();
    spin.onPointerDown(at(100));
    vi.advanceTimersByTime(16);
    spin.onPointerMove(at(130));
    spin.onPointerCancel();
    vi.advanceTimersByTime(4000);
    expect(seen).toEqual({ angle: 0, worn: [] });
  });

  it("a push to the left turns it back, and it always stops facing forward", () => {
    const { spin, seen } = phone();
    spin.onPointerDown(at(300));
    for (const x of [270, 230, 180, 120, 60]) {
      vi.advanceTimersByTime(16);
      spin.onPointerMove(at(x));
    }
    spin.onPointerUp();
    vi.advanceTimersByTime(5000);
    expect(seen.worn[0]).toBe(4);
    expect(seen.angle).toBeLessThan(0);
    expect(Math.abs(seen.angle % 360)).toBe(0);
  });

  /** A finger that goes from one place to the other and rests there before it lets go. */
  const slowly = (spin: ReturnType<typeof phone>["spin"], from: number, to: number, target?: string) => {
    spin.onPointerDown(at(from, target));
    for (let i = 1; i <= 30; i++) {
      vi.advanceTimersByTime(16);
      spin.onPointerMove(at(from + ((to - from) * i) / 30, target));
    }
    vi.advanceTimersByTime(200);
    spin.onPointerUp();
    vi.advanceTimersByTime(5000);
  };

  it("a slow push of a third of the screen is enough, either way", () => {
    const right = phone();
    slowly(right.spin, 100, 230);
    expect(right.seen).toEqual({ angle: 360, worn: [1] });
    const left = phone();
    slowly(left.spin, 330, 200);
    expect(left.seen).toEqual({ angle: -360, worn: [4] });
  });

  it("a short push lets the phone fall back, and so does one that comes back", () => {
    const { spin, seen } = phone();
    slowly(spin, 100, 170);
    expect(seen).toEqual({ angle: 0, worn: [] });
    spin.onPointerDown(at(100));
    for (const x of [200, 300, 420, 300, 200, 110]) {
      vi.advanceTimersByTime(16);
      spin.onPointerMove(at(x));
    }
    vi.advanceTimersByTime(200);
    spin.onPointerUp();
    vi.advanceTimersByTime(5000);
    expect(seen).toEqual({ angle: 0, worn: [1, 0] });
  });

  it("a push may begin on a sample; a press on one is left to it", () => {
    const { spin, seen } = phone();
    slowly(spin, 340, 180, SAMPLE);
    expect(seen).toEqual({ angle: -360, worn: [4] });
    spin.onPointerDown(at(340, SAMPLE));
    spin.onPointerMove(at(346, SAMPLE));
    spin.onPointerUp();
    vi.advanceTimersByTime(4000);
    expect(seen).toEqual({ angle: -360, worn: [4] });
  });

  it("a mouse let go outside the scene does not come back holding the phone", () => {
    const { spin, seen } = phone();
    spin.onPointerDown(at(340, SAMPLE));
    spin.onPointerMove(at(60, SAMPLE, 0));
    spin.onPointerMove(at(200, SAMPLE, 0));
    vi.advanceTimersByTime(2000);
    expect(seen).toEqual({ angle: 0, worn: [] });
  });

  it("a chosen cover goes on in one turn, past all the others", () => {
    const { spin, seen } = phone();
    spin.wear(3);
    vi.advanceTimersByTime(4000);
    expect(seen).toEqual({ angle: 360, worn: [3] });
  });

  it("shows by itself that it turns, without changing the cover, unless it was touched", () => {
    const { spin, seen } = phone();
    let most = 0;
    const free = spin.start();
    for (let t = 0; t < 4000; t += 16) {
      vi.advanceTimersByTime(16);
      most = Math.max(most, Math.abs(seen.angle));
    }
    expect(most).toBeGreaterThan(15);
    expect(seen).toEqual({ angle: 0, worn: [] });
    free();
  });

  it("changes at once for those who asked for no movement", () => {
    still = true;
    const { spin, seen } = phone();
    spin.wear(2);
    expect(seen).toEqual({ angle: 360, worn: [2] });
  });
});
