// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { holdable, type Way } from "./drag";

afterEach(() => document.body.replaceChildren());

function thing(way: Way) {
  const el = document.body.appendChild(document.createElement("button"));
  el.setPointerCapture = () => undefined;
  const pressed = vi.fn();
  document.body.addEventListener("click", pressed, { once: true });
  const hold = { take: vi.fn(() => true), move: vi.fn(), drop: vi.fn() };
  holdable(el, way, hold);
  const mouse = (type: string, x: number, y: number) =>
    el.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, detail: 1 }), { pointerType: "mouse", pointerId: 1 }));
  const finger = (type: string, x: number, y: number) => {
    const at = { identifier: 1, clientX: x, clientY: y };
    const e = Object.assign(new Event(type, { bubbles: true, cancelable: true }), { changedTouches: [at], touches: type === "touchend" ? [] : [at] });
    el.dispatchEvent(e);
    return e;
  };
  return { el, hold, pressed, mouse, finger };
}

it("letting go of a carried thing is not a press, however long the mouse stood still", () => {
  const { hold, pressed, mouse } = thing("any");
  mouse("pointerdown", 10, 10);
  mouse("pointermove", 60, 40);
  mouse("pointerup", 60, 40);
  mouse("click", 60, 40);
  expect(hold.move).toHaveBeenCalledWith(60, 40);
  expect(hold.drop).toHaveBeenCalledOnce();
  expect(pressed).not.toHaveBeenCalled();
});

it("a press in place is a press, and so is the keyboard's after a carry", () => {
  const still = thing("any");
  still.mouse("pointerdown", 10, 10);
  still.mouse("pointermove", 12, 11);
  still.mouse("pointerup", 12, 11);
  still.mouse("click", 12, 11);
  expect(still.pressed).toHaveBeenCalledOnce();

  const carried = thing("any");
  carried.mouse("pointerdown", 10, 10);
  carried.mouse("pointermove", 60, 10);
  carried.mouse("pointerup", 60, 10);
  carried.el.click();
  expect(carried.pressed).toHaveBeenCalledOnce();
});

it("a finger that goes another way scrolls the page", () => {
  const { hold, finger } = thing("down");
  finger("touchstart", 50, 200);
  expect(finger("touchmove", 50, 160).defaultPrevented).toBe(false);
  expect(finger("touchmove", 50, 260).defaultPrevented).toBe(false);
  expect(hold.take).not.toHaveBeenCalled();
  finger("touchend", 50, 260);
  finger("touchstart", 50, 200);
  expect(finger("touchmove", 50, 230).defaultPrevented).toBe(true);
  expect(hold.take).toHaveBeenCalledWith(50, 200);
});
