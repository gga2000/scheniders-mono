// @vitest-environment jsdom
import type { PointerEvent } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeLever } from "./lever";

const R = 100;
/** A finger on the handle, this many degrees from straight up. */
const on = (angle: number) =>
  ({ clientX: R + Math.sin((angle * Math.PI) / 180) * R, clientY: R - Math.cos((angle * Math.PI) / 180) * R, pointerId: 1, currentTarget: { setPointerCapture: () => {} } }) as unknown as PointerEvent<HTMLElement>;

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

function box(side: 1 | -1 = 1) {
  const now = { angle: 0, strikes: [] as boolean[] };
  const hub = document.createElement("div");
  hub.getBoundingClientRect = () => new DOMRect(0, 0, 2 * R, 2 * R);
  const lever = makeLever(side, () => hub, (angle) => (now.angle = angle), (lit) => now.strikes.push(lit));
  return { lever, now };
}

describe("the big switch", () => {
  it("a press throws it over, and another throws it back", () => {
    const { lever, now } = box();
    lever.onPointerDown(on(-47));
    lever.onPointerUp();
    vi.advanceTimersByTime(3000);
    expect(now).toEqual({ angle: 47, strikes: [true] });
    lever.toggle();
    vi.advanceTimersByTime(3000);
    expect(now).toEqual({ angle: -47, strikes: [true, false] });
  });

  it("lies where it was when the page takes the finger to scroll", () => {
    const { lever, now } = box();
    lever.onPointerDown(on(-47));
    lever.onPointerCancel();
    lever.onPointerDown(on(-47));
    lever.onPointerMove(on(-20));
    lever.onPointerCancel();
    vi.advanceTimersByTime(3000);
    expect(now).toEqual({ angle: -47, strikes: [] });
  });

  it("falls over once it is dragged past the middle, and back when it is not", () => {
    const { lever, now } = box();
    lever.onPointerDown(on(-47));
    lever.onPointerMove(on(-20));
    lever.onPointerUp();
    vi.advanceTimersByTime(3000);
    expect(now).toEqual({ angle: -47, strikes: [] });
    lever.onPointerDown(on(-47));
    lever.onPointerMove(on(8));
    vi.advanceTimersByTime(3000);
    expect(now).toEqual({ angle: 47, strikes: [true] });
  });

  it("the light is on the other side where the page reads the other way", () => {
    const { lever, now } = box(-1);
    lever.toggle();
    vi.advanceTimersByTime(3000);
    expect(now).toEqual({ angle: -47, strikes: [true] });
  });

  it("a shopper who scrolls past gets the light without touching it", () => {
    const { lever, now } = box();
    const stage = document.createElement("section");
    let bottom = 800;
    stage.getBoundingClientRect = () => new DOMRect(0, bottom - 700, 390, 700);
    const free = lever.start(stage);
    window.dispatchEvent(new Event("scroll"));
    expect(now.strikes).toEqual([]);
    bottom = window.innerHeight * 0.5;
    window.dispatchEvent(new Event("scroll"));
    vi.advanceTimersByTime(3000);
    expect(now.strikes).toEqual([true]);
    free();
  });

  it("twitches until it is touched, but never throws itself", () => {
    const { lever, now } = box();
    const stage = document.createElement("section");
    stage.getBoundingClientRect = () => new DOMRect(0, 0, 390, window.innerHeight);
    const free = lever.start(stage);
    let up = -47;
    for (let t = 0; t < 9000; t += 16) {
      vi.advanceTimersByTime(16);
      if (now.angle !== 0) up = Math.max(up, now.angle);
    }
    expect(up).toBeGreaterThan(-45);
    expect(up).toBeLessThan(0);
    expect(now.strikes).toEqual([]);
    free();
  });

  it("changes at once for those who asked for no movement", () => {
    still = true;
    const { lever, now } = box();
    lever.toggle();
    expect(now).toEqual({ angle: 47, strikes: [true] });
  });
});
