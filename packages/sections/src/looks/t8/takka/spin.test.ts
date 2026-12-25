// @vitest-environment jsdom
import type { PointerEvent } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeSpin } from "./spin";

const at = (clientX: number) => ({ clientX, pointerId: 1, currentTarget: { setPointerCapture: () => {} } }) as unknown as PointerEvent<HTMLElement>;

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
  const spin = makeSpin(covers, (angle) => (seen.angle = angle), (cover) => seen.worn.push(cover));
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
