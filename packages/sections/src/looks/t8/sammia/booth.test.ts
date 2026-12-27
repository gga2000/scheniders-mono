// @vitest-environment jsdom
import type { KeyboardEvent, PointerEvent } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LOUDEST, angleOf, makeBooth } from "./booth";
import { beatAt } from "./drum";

const SIZE = 200;
/** A finger on the knob, this many degrees from the top and this far out. */
function on(angle: number, out = 0.8) {
  const rad = (angle * Math.PI) / 180;
  const half = SIZE / 2;
  return {
    clientX: half + Math.sin(rad) * half * out,
    clientY: half - Math.cos(rad) * half * out,
    pointerId: 1,
    currentTarget: { getBoundingClientRect: () => new DOMRect(0, 0, SIZE, SIZE), setPointerCapture: () => {} },
  } as unknown as PointerEvent<HTMLElement>;
}
const key = (name: string) => ({ key: name, preventDefault: () => {} }) as unknown as KeyboardEvent<HTMLElement>;

let see: (seen: boolean) => void;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "requestAnimationFrame", "cancelAnimationFrame", "performance"] });
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(told: (entries: { isIntersecting: boolean }[]) => void) {
        see = (isIntersecting) => told([{ isIntersecting }]);
      }
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function booth(first = 4) {
  const now = { at: 0, level: -1, draws: 0 };
  const knob = makeBooth(
    (at) => {
      now.at = at;
      now.draws++;
    },
    (level) => (now.level = level),
    () => {},
  );
  const free = knob.start(document.createElement("div"), first);
  see(true);
  return { knob, now, free };
}

describe("the volume knob", () => {
  it("turns itself up once it is seen", () => {
    const { now, free } = booth(4);
    vi.advanceTimersByTime(3000);
    expect(now).toMatchObject({ at: 4, level: 4 });
    free();
  });

  it("stands at its first loudness from the start when the shopper asks for no movement", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    const { now, free } = booth(4);
    for (const ms of [50, 500, 3000]) {
      vi.advanceTimersByTime(ms);
      expect(now).toMatchObject({ at: 4, level: 4 });
    }
    free();
  });

  it("stays as loud as it was when the page takes the finger to scroll", () => {
    const { knob, now, free } = booth(4);
    vi.advanceTimersByTime(3000);
    for (const finger of [on(90), on(0, 0.1)]) {
      knob.onPointerDown(finger);
      knob.onPointerCancel();
      vi.advanceTimersByTime(3000);
      expect(now).toMatchObject({ at: 4, level: 4 });
    }
    knob.onPointerDown(on(0));
    knob.onPointerMove(on(60));
    knob.onPointerCancel();
    vi.advanceTimersByTime(3000);
    expect(now).toMatchObject({ at: 4, level: 4 });
    free();
  });

  it("goes where its rim is pressed, and one louder from its middle", () => {
    const { knob, now, free } = booth(0);
    knob.onPointerDown(on(angleOf(7)));
    knob.onPointerUp();
    vi.advanceTimersByTime(2000);
    expect(now.level).toBe(7);
    knob.onPointerDown(on(0, 0));
    knob.onPointerUp();
    vi.advanceTimersByTime(2000);
    expect(now.level).toBe(8);
    free();
  });

  it("follows a turning finger and stops at both ends", () => {
    const { knob, now, free } = booth(0);
    knob.onPointerDown(on(angleOf(0)));
    for (let a = angleOf(0); a <= angleOf(LOUDEST) + 60; a += 20) knob.onPointerMove(on(a));
    vi.advanceTimersByTime(50);
    expect(now.at).toBe(LOUDEST);
    knob.onPointerUp();
    for (let i = 0; i < 14; i++) knob.onKeyDown(key("ArrowDown"));
    vi.advanceTimersByTime(3000);
    expect(now).toMatchObject({ at: 0, level: 0 });
    free();
  });

  it("draws nothing while it is silent or out of sight", () => {
    const { now, free } = booth(3);
    vi.advanceTimersByTime(3000);
    see(false);
    vi.advanceTimersByTime(100);
    const before = now.draws;
    vi.advanceTimersByTime(1000);
    expect(now.draws).toBe(before);
    free();
  });
});

describe("the beat", () => {
  it("is struck hardest at the start of every bar, and dies away", () => {
    const bar = 1220;
    const all = Array.from({ length: bar }, (_, ms) => beatAt(ms));
    expect(Math.max(...all)).toBe(beatAt(0));
    expect(beatAt(0)).toBe(1);
    expect(beatAt(bar)).toBeCloseTo(1);
    expect(beatAt(110)).toBeLessThan(0.35);
    all.forEach((b) => expect(b).toBeGreaterThanOrEqual(0));
  });
});
