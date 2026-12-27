// @vitest-environment jsdom
// The sound of the speaker: it begins with the shopper's press, gets louder
// as the knob turns, and is quiet out of sight.

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SoundUpClient } from "./sound_up.client";

/** A number of the sound machine that remembers what it was last told. */
class Dial {
  value = 0;
  setValueAtTime = (to: number) => void (this.value = to);
  exponentialRampToValueAtTime = () => {};
  setTargetAtTime = (to: number) => void (this.value = to);
}
/** A part of the sound machine, joined to the next. */
const part = () => ({ gain: new Dial(), frequency: new Dial(), Q: new Dial(), buffer: null, type: "", start: vi.fn(), stop: () => {}, connect: <T,>(to: T) => to });

let machines: FakeAudio[] = [];
class FakeAudio {
  state = "suspended";
  currentTime = 0;
  sampleRate = 800;
  destination = {};
  parts: ReturnType<typeof part>[] = [];
  constructor() {
    machines.push(this);
  }
  make = () => {
    const made = part();
    this.parts.push(made);
    return made;
  };
  createGain = this.make;
  createOscillator = this.make;
  createBiquadFilter = this.make;
  createBufferSource = this.make;
  createDynamicsCompressor = this.make;
  createBuffer = () => ({ getChannelData: () => new Float32Array(100) });
  resume = async () => void (this.state = "running");
  suspend = async () => void (this.state = "suspended");
}

let see: (seen: boolean) => void;
beforeEach(() => {
  machines = [];
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "requestAnimationFrame", "cancelAnimationFrame", "performance"] });
  // No movement: the knob stands at its place at once, and nothing is drawn.
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  vi.stubGlobal("AudioContext", FakeAudio);
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(told: (entries: { isIntersecting: boolean }[]) => void) {
        see = (isIntersecting) => act(() => told([{ isIntersecting }]));
      }
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const press = () => fireEvent.click(screen.getByRole("button", { name: /اسمعه|سكّته/ }));
const louder = () => {
  fireEvent.keyDown(screen.getByRole("slider"), { key: "ArrowUp" });
  wait(1500);
};
const level = () => Number(screen.getByRole("slider").getAttribute("aria-valuenow"));
/** Whether it plays, and how loud: the last gain on the way out. */
const sound = () => ({ plays: machines[0]?.state === "running", loud: machines[0]?.parts[1]?.gain.value ?? 0 });

function draw() {
  render(<SoundUpClient heading="علّي الصوت" bands={[{ word: "ساكت", product: null }, { word: "يسمعك الشارع", product: null }]} sound button={null} locale="ar" />);
  see(true);
  wait(1500);
}

describe("the sound of the speaker", () => {
  it("waits for the shopper's press", () => {
    draw();
    louder();
    expect(machines).toEqual([]);
    press();
    expect(sound().plays).toBe(true);
  });

  it("goes on, louder, while the knob turns", () => {
    draw();
    press();
    const [from, before] = [level(), sound().loud];
    louder();
    louder();
    expect(level()).toBe(from + 2);
    expect(sound().plays).toBe(true);
    expect(sound().loud).toBeGreaterThan(before);
  });

  it("starts as loud as the knob stands", () => {
    draw();
    press();
    const at = sound().loud;
    press();
    louder();
    expect(sound().plays).toBe(false);
    press();
    expect(sound()).toEqual({ plays: true, loud: expect.closeTo(((level() / 10) ** 1.6 / ((level() - 1) / 10) ** 1.6) * at) });
  });

  it("is quiet out of sight and goes on when it is back", () => {
    draw();
    press();
    see(false);
    expect(sound().plays).toBe(false);
    see(true);
    expect(sound().plays).toBe(true);
  });

  it("is quiet while the shopper is in another tab", () => {
    draw();
    press();
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    fireEvent(document, new Event("visibilitychange"));
    expect(sound().plays).toBe(false);
    hidden.mockReturnValue(false);
    fireEvent(document, new Event("visibilitychange"));
    expect(sound().plays).toBe(true);
  });

  it("stays off once it was turned off", () => {
    draw();
    press();
    press();
    louder();
    see(false);
    see(true);
    expect(sound().plays).toBe(false);
  });
});
