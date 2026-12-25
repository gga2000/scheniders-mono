// @vitest-environment jsdom
// The order button's answer: what it says, what a screen reader hears, and
// that the green only moves when motion is on.
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CHUNKY_PRESS, OrderPressBody, type OrderPress } from "./order-press";

const SENDING: OrderPress = { stage: "sending", says: "دا نأكد طلبك…" };
const CHECKING: OrderPress = { stage: "sending", says: "دا نتأكد من طلبك…" };
const PLACED: OrderPress = { stage: "placed", says: "طلبك وصلنا!", number: { label: "رقم الطلب", value: "4261224012" } };

const animate = vi.fn();
let calm = false;

beforeEach(() => {
  calm = false;
  animate.mockClear();
  vi.stubGlobal("matchMedia", () => ({ matches: calm }));
  HTMLElement.prototype.animate = animate;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(HTMLElement.prototype, "animate");
});

function mount(press: OrderPress) {
  const button = (now: OrderPress) => (
    <button type="submit">
      <OrderPressBody press={now} from="ثبّت طلبي" rtl {...CHUNKY_PRESS} />
    </button>
  );
  const view = render(button(press));
  return {
    button: () => view.getByRole("button"),
    heard: () => view.getByRole("button").querySelectorAll(".bk-press-line:not([aria-hidden])"),
    turn: (now: OrderPress) => view.rerender(button(now)),
  };
}

describe("OrderPressBody", () => {
  it("lets the label leave and says one thing at a time", () => {
    const v = mount(SENDING);
    expect([...v.heard()].map((line) => line.textContent)).toEqual([SENDING.says]);
    v.turn(CHECKING);
    expect([...v.heard()].map((line) => line.textContent)).toEqual([CHECKING.says]);
    v.turn(PLACED);
    expect([...v.heard()].map((line) => line.textContent)).toEqual(["طلبك وصلنا!4261224012رقم الطلب"]);
    // Every line it said keeps its place, so the disc beside them stands still.
    expect(v.button().querySelectorAll(".bk-press-line")).toHaveLength(4);
  });

  it("opens the green from the disc when the order is saved", () => {
    const v = mount(SENDING);
    expect(v.button().querySelector(".bg-bk-success")).toBeNull();
    v.turn(PLACED);
    expect(v.button().querySelector(".bg-bk-success")).not.toBeNull();
    expect(animate.mock.calls[0][0].clipPath[0]).toMatch(/^circle\(/);
  });

  it("simply turns green when motion is off", () => {
    calm = true;
    const v = mount(SENDING);
    v.turn(PLACED);
    expect(v.button().querySelector(".bg-bk-success")).not.toBeNull();
    expect(animate).not.toHaveBeenCalled();
  });
});
