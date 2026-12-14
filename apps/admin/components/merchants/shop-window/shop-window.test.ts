import { describe, expect, it } from "vitest";
import type { ShopStatusLine } from "@/lib/shop-status";
import { queuePlace, useShopWindow } from "@/store/use-shop-window";
import { coverShare, shortFor, verdictTone } from "./shop-verdict";

const line = (tone: ShopStatusLine["tone"]): ShopStatusLine => ({ tone, label: "x", sentence: "x", next: null });

describe("the shop window's band colour", () => {
  it("is red for a locked shop, whatever the desk says", () => {
    expect(verdictTone(line("locked"), null)).toBe("red");
    expect(verdictTone(line("locked"), "paying")).toBe("red");
    expect(verdictTone(line("trial"), "trial_unpaid")).toBe("red");
  });

  it("is amber when a date needs a step: a trial, a pause, a short wallet, renewal off", () => {
    expect(verdictTone(line("trial"), "trial")).toBe("amber");
    expect(verdictTone(line("paused"), null)).toBe("amber");
    expect(verdictTone(line("paying"), "renew_short")).toBe("amber");
    expect(verdictTone(line("paying"), "renewal_off")).toBe("amber");
  });

  it("is green for a paying shop with nothing due, and grey when nothing is billed", () => {
    expect(verdictTone(line("paying"), "paying")).toBe("green");
    expect(verdictTone(line("paying"), null)).toBe("green");
    expect(verdictTone(line("hold"), "on_hold")).toBe("grey");
    expect(verdictTone(line("internal"), "internal")).toBe("grey");
    expect(verdictTone(line("ended"), "left")).toBe("grey");
  });
});

describe("what the wallet lacks for the next charge", () => {
  it("is the difference, in whole IQD, and never under zero", () => {
    expect(shortFor(11_500, 25_000)).toBe(13_500);
    expect(shortFor(25_000, 25_000)).toBe(0);
    expect(shortFor(40_000, 25_000)).toBe(0);
  });

  it("is nothing when nothing is charged", () => {
    expect(shortFor(0, 0)).toBe(0);
    expect(coverShare(0, 0)).toBe(1);
  });

  it("fills the bar between empty and full", () => {
    expect(coverShare(11_500, 25_000)).toBeCloseTo(0.46);
    expect(coverShare(90_000, 25_000)).toBe(1);
    expect(coverShare(-500, 25_000)).toBe(0);
  });
});

describe("the list the window pages through", () => {
  it("names the place and both neighbours", () => {
    expect(queuePlace(["a", "b", "c"], "b")).toEqual({ at: 1, of: 3, previous: "a", next: "c" });
  });

  it("has no neighbour past either end", () => {
    expect(queuePlace(["a", "b"], "a")?.previous).toBeNull();
    expect(queuePlace(["a", "b"], "b")?.next).toBeNull();
  });

  it("is null for a shop the list does not hold, so no pager is drawn", () => {
    expect(queuePlace(["a"], "z")).toBeNull();
  });

  it("opens a shop, with a form when asked, and closing forgets both", () => {
    useShopWindow.getState().open("a", "money");
    expect(useShopWindow.getState()).toMatchObject({ shopId: "a", startForm: "money" });
    useShopWindow.getState().open("b");
    expect(useShopWindow.getState()).toMatchObject({ shopId: "b", startForm: null });
    useShopWindow.getState().close();
    expect(useShopWindow.getState().shopId).toBeNull();
  });
});
