// @vitest-environment jsdom
// When the ball goes into the net on the thank-you page. The goal itself is
// `goal.ts`; here it only writes down what it was asked to do.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { goalIn } from "./goal";
import { ThanksGoal } from "./thanks_goal.client";

const play = { kickAt: vi.fn(), choose: vi.fn(), chosen: vi.fn(() => 0), pieceOf: vi.fn(() => -1), tie: vi.fn(), stop: vi.fn() };
vi.mock("./goal", () => ({ goalIn: vi.fn(() => play) }));

const PIECES = (
  <div data-thanks-pieces={2}>
    <span>
      <img src="http://shop.test/_next/image?url=%2Fexample-products%2Flooks%2Ft1_track%2Fp2.webp&w=640" alt="" />
    </span>
    <span>
      <img src="http://shop.test/uploads/shirt.webp" alt="" />
    </span>
  </div>
);
const page = (ordered: React.ReactNode, field = "heading_i18n") => (
  <div data-order-stage="">
    <h1 data-i18n-field={field}>گول!</h1>
    {ordered}
    <ThanksGoal locale="ar" />
  </div>
);
const settled = () => new Promise((done) => setTimeout(done, 20));

let still = false;
beforeEach(() => {
  still = false;
  vi.clearAllMocks();
  vi.stubGlobal("matchMedia", () => ({ matches: still }));
  Object.assign(HTMLElement.prototype, { animate: vi.fn(), getAnimations: () => [] });
  HTMLImageElement.prototype.decode = () => Promise.resolve();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the goal on the thank-you page", () => {
  it("waits until the page knows what was ordered, then the ball goes in by itself, once", async () => {
    const { rerender, container } = render(page(<div data-order-parcel="" />));
    await settled();
    expect(play.kickAt).not.toHaveBeenCalled();

    rerender(page(PIECES));
    await waitFor(() => expect(play.kickAt).toHaveBeenCalledWith(0));
    container.querySelector("[data-thanks-pieces]")?.append(document.createElement("span"));
    await settled();
    expect(play.kickAt).toHaveBeenCalledTimes(1);
  });

  it("leaves the ball on its spot when nothing may move", async () => {
    still = true;
    render(page(PIECES));
    await settled();
    expect(play.kickAt).not.toHaveBeenCalled();
  });

  it("leaves the last kick to a shopper who still has to confirm the order", async () => {
    render(page(PIECES, "call_card_heading_i18n"));
    await settled();
    expect(play.kickAt).not.toHaveBeenCalled();
  });

  it("does not take a second kick from a shopper who was faster", async () => {
    render(page(PIECES));
    const rules = vi.mocked(goalIn).mock.calls[0][1];
    rules.shouts(0);
    await settled();
    expect(play.kickAt).not.toHaveBeenCalled();
  });

  it("shoots at the piece that is tapped, and knows the look's own photos by their file", async () => {
    const { container } = render(page(PIECES, "call_card_heading_i18n"));
    const [, rules] = vi.mocked(goalIn).mock.calls[0];
    const places = rules.places();
    expect(places.map((place) => rules.hold?.(place))).toEqual(["p2", undefined]);
    play.pieceOf.mockReturnValueOnce(1);
    fireEvent.click(places[1]);
    expect(play.kickAt).toHaveBeenCalledWith(1);
    fireEvent.click(container.querySelector("h1") as HTMLElement);
    expect(play.kickAt).toHaveBeenCalledTimes(1);
  });
});
