// @vitest-environment jsdom
import { useRef, useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useGlidingCards } from "./use-gliding-cards";

const animate = vi.fn();
let still = false;
beforeEach(() => {
  still = false;
  animate.mockClear();
  Element.prototype.animate = function (this: Element, ...args: Parameters<Element["animate"]>) {
    animate(this.textContent, ...args);
    return {} as Animation;
  };
  Element.prototype.getAnimations = () => [];
  vi.stubGlobal("matchMedia", () => ({ matches: still }));
  // Each card stands 100px under the one before it.
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    return new DOMRect(0, [...(this.parentElement?.children ?? [])].indexOf(this) * 100, 100, 100);
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Reflect.deleteProperty(Element.prototype, "animate");
  Reflect.deleteProperty(Element.prototype, "getAnimations");
});

function List({ orders }: { orders: string[] }) {
  const grid = useRef<HTMLDivElement>(null);
  const { remember } = useGlidingCards(grid);
  const [at, setAt] = useState(0);
  return (
    <>
      <button onClick={() => { remember(); setAt(at + 1); }}>sort</button>
      <button onClick={() => setAt(at + 1)}>type</button>
      <div ref={grid}>{[...orders[at]].map((name) => <p key={name}>{name}</p>)}</div>
    </>
  );
}
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

it("sends each card from its old place to its new one, and lets a new card fade in", () => {
  render(<List orders={["abc", "cbd"]} />);
  press("sort");
  const moves = Object.fromEntries(animate.mock.calls.map(([name, frames]) => [name, frames[0]]));
  expect(moves).toEqual({ c: { transform: "translate(0px, 200px)" }, d: { opacity: 0, transform: "scale(.96)" } });
});

it("leaves the cards alone for any other change, and where nothing may move", () => {
  render(<List orders={["abc", "cba", "abc"]} />);
  press("type");
  still = true;
  press("sort");
  expect(animate).not.toHaveBeenCalled();
});
