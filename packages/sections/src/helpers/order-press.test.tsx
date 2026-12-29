// @vitest-environment jsdom
// The order button's answer: what it says, what a screen reader hears, that the
// words fit a narrow button, and that the green only moves when motion is on.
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

  describe("on a phone with little room beside the ring", () => {
    /**
     * A button this high with 98 px beside its disc, and words 20 px high that
     * are this wide on one line. On two lines each half takes half of that.
     */
    const room = (high: number, natural: number) => {
      const size = (el: HTMLElement) => parseFloat(el.style.fontSize);
      const wraps = (el: HTMLElement) => el.style.whiteSpace === "normal";
      vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(98);
      vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(high);
      vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) {
        return Math.round((size(this) * natural) / (wraps(this) ? 2 : 1));
      });
      vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
        const words = this.querySelector<HTMLElement>("bdi > span")!;
        return Math.round(size(words) * 25 * (wraps(words) ? 2 : 1));
      });
    };
    const words = (press: OrderPress) => {
      const { style } = mount(press).heard()[0].querySelector<HTMLElement>("bdi > span")!;
      return { size: parseFloat(style.fontSize), lines: style.whiteSpace === "normal" ? 2 : 1 };
    };
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it("leaves words that fit at their size", () => {
      room(56, 100);
      expect(words(SENDING)).toEqual({ size: 0.88, lines: 1 });
    });

    it("makes slightly longer words smaller, so they stay on one line", () => {
      room(56, 130);
      const said = words(SENDING);
      expect(said.lines).toBe(1);
      expect(said.size * 130).toBeLessThanOrEqual(98);
      expect(said.size).toBeGreaterThan(0.7);
    });

    it("puts long words on two lines when that keeps them larger", () => {
      room(56, 200);
      expect(words(SENDING)).toEqual({ size: 0.88, lines: 2 });
    });

    it("keeps them on one line when the button is too low for two", () => {
      room(38, 145);
      const said = words(SENDING);
      expect(said.lines).toBe(1);
      expect(said.size * 145).toBeLessThanOrEqual(98);
    });

    it("never makes them too small to read", () => {
      room(56, 400);
      expect(words(SENDING)).toEqual({ size: 0.616, lines: 2 });
    });
  });
});
