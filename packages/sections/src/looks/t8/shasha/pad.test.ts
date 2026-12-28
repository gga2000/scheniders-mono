// @vitest-environment jsdom
import type { PointerEvent } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makePad } from "./pad";

const W = 400;
const H = 260;

/** A screen with a folder, and behind it one that is covered by a window. */
function desk() {
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, box: DOMRect, into?: HTMLElement) => {
    const made = document.createElement(tag);
    made.getBoundingClientRect = () => box;
    into?.append(made);
    return made;
  };
  const screen = el("div", new DOMRect(0, 0, W, H));
  const folder = el("button", new DOMRect(40, 40, 60, 60), screen);
  const away = el("div", new DOMRect(0, 0, W, H), screen);
  away.setAttribute("inert", "");
  const covered = el("button", new DOMRect(180, 120, 60, 60), away);
  const arrow = document.createElement("span");
  arrow.animate = vi.fn();
  const pressed = { folder: vi.fn(), covered: vi.fn() };
  folder.addEventListener("click", pressed.folder);
  covered.addEventListener("click", pressed.covered);
  return { screen, arrow, folder, pressed };
}

const on = (clientX: number, clientY: number, timeStamp: number) => ({ clientX, clientY, timeStamp, pointerId: 1, currentTarget: { setPointerCapture: () => {} } }) as unknown as PointerEvent<HTMLElement>;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "requestAnimationFrame", "cancelAnimationFrame", "performance"] });
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the trackpad", () => {
  it("moves the arrow by the finger, and a tap presses what is under it", () => {
    const { screen, arrow, folder, pressed } = desk();
    const used = vi.fn();
    const pad = makePad(() => ({ screen, arrow }), used);
    pad.over(on(200, 150, 0));
    pad.onPointerDown(on(300, 500, 100));
    pad.onPointerMove(on(225, 454, 200));
    pad.onPointerUp(on(225, 454, 900));
    expect(folder.hasAttribute("data-under")).toBe(true);
    // That was a stroke: it presses nothing.
    expect(pressed.folder).not.toHaveBeenCalled();
    pad.onPointerDown(on(225, 454, 1000));
    pad.onPointerUp(on(226, 454, 1100));
    expect(pressed.folder).toHaveBeenCalledOnce();
    expect(used).toHaveBeenCalledOnce();
  });

  it("puts the arrow away for a finger on the screen itself, and back for the trackpad and the mouse", () => {
    const { screen, arrow } = desk();
    const pad = makePad(() => ({ screen, arrow }), vi.fn());
    pad.over({ ...on(70, 70, 0), pointerType: "touch" });
    expect(arrow.style.opacity).toBe("0");
    pad.onPointerDown(on(225, 454, 1000));
    expect(arrow.style.opacity).toBe("");
    pad.over({ ...on(70, 70, 0), pointerType: "touch" });
    pad.over({ ...on(80, 70, 0), pointerType: "mouse" });
    expect(arrow.style.opacity).toBe("");
  });

  it("presses nothing when the finger is taken from it", () => {
    const { screen, arrow, pressed } = desk();
    const pad = makePad(() => ({ screen, arrow }), vi.fn());
    pad.over(on(70, 70, 0));
    pad.onPointerDown(on(225, 454, 1000));
    pad.onPointerCancel();
    pad.onPointerUp(on(225, 454, 1100));
    expect(pressed.folder).not.toHaveBeenCalled();
  });

  it("does not press what lies behind an open window", () => {
    const { screen, arrow, pressed } = desk();
    const pad = makePad(() => ({ screen, arrow }), vi.fn());
    pad.over(on(210, 150, 0));
    pad.onPointerDown(on(300, 500, 100));
    pad.onPointerUp(on(300, 500, 180));
    expect(pressed.covered).not.toHaveBeenCalled();
  });

  it("keeps the arrow on the screen", () => {
    const { screen, arrow } = desk();
    const pad = makePad(() => ({ screen, arrow }), vi.fn());
    pad.onPointerDown(on(300, 500, 0));
    pad.onPointerMove(on(2300, -1500, 50));
    expect([arrow.style.left, arrow.style.top]).toEqual(["98.5%", "1.5%"]);
  });

  it("goes to the first folder by itself, and stops the moment it is touched", () => {
    const { screen, arrow, folder } = desk();
    const pad = makePad(() => ({ screen, arrow }), vi.fn());
    const free = pad.start(500);
    vi.advanceTimersByTime(2000);
    expect(folder.hasAttribute("data-under")).toBe(true);
    pad.over(on(300, 200, 0));
    vi.advanceTimersByTime(2000);
    expect(arrow.style.left).toBe("75%");
    free();
  });
});
