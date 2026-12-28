// @vitest-environment jsdom
// The add button of the t2 cards once the product is in the cart: where − and
// + stand, and how they fold into the count on a small tile.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useCart } from "../../helpers/cart-store";
import { AddButton } from "./add.client";
import type { AddItem } from "./kit";

const ITEM: AddItem = { id: "p1", name: "سماعة", price: 25_000, image_url: null, max: 3 };
const button = (folds = false) => <AddButton item={ITEM} locale="ar" className="" stepperClassName="" folds={folds} />;
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const inCart = () => useCart.getState().items.reduce((n, i) => n + i.quantity, 0);
const folded = () => document.querySelector("[data-folded]") !== null;
const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

beforeEach(() => {
  vi.useFakeTimers();
  window.localStorage.clear();
  useCart.setState({ items: [] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("− n + on a card", () => {
  it("+ is the last in reading order, where the thumb that added it still is", () => {
    render(button());
    press("ضيف سماعة للسلة");
    const row = screen.getByRole("button", { name: "نقّص" }).parentElement as HTMLElement;
    expect([...row.children].map((el) => el.getAttribute("aria-label") ?? el.textContent)).toEqual(["نقّص", "1", "زيد"]);
    expect(row.className).not.toContain("direction");
    press("زيد");
    expect(inCart()).toBe(2);
  });

  it("stays open for a look that has the room", async () => {
    render(button());
    press("ضيف سماعة للسلة");
    await pass(10_000);
    expect(folded()).toBe(false);
    expect(document.querySelector("[data-unfold]")).toBeNull();
  });

  it("folds some time after the last tap, and the count opens it again", async () => {
    render(button(true));
    press("ضيف سماعة للسلة");
    await pass(2000);
    press("زيد");
    await pass(2000);
    expect(folded()).toBe(false);
    await pass(1000);
    expect(folded()).toBe(true);
    press("2 بالسلة، غيّر العدد");
    expect(folded()).toBe(false);
    press("نقّص");
    press("نقّص");
    expect(inCart()).toBe(0);
    expect(screen.getByRole("button", { name: "ضيف سماعة للسلة" })).toBeTruthy();
  });

  it("a product that was in the cart already shows its count at once", () => {
    useCart.getState().addItem({ product_id: "p1", variant_id: null, name: "سماعة", variant_name: null, price: 25_000, quantity: 2, image_url: null, base_price: 25_000 });
    render(button(true));
    expect(folded()).toBe(true);
    expect(screen.getByRole("button", { name: "2 بالسلة، غيّر العدد" })).toBeTruthy();
  });
});
