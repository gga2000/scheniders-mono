// @vitest-environment jsdom
// The four stops of the shopper's order page, and the van that drives to the one the order is at.

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import type { OrderPageOrder } from "@/lib/order-page-view";
import { Journey } from "./journey";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let page: HTMLElement;
let root: Root;
beforeEach(() => {
  page = document.body.appendChild(document.createElement("main"));
  root = createRoot(page);
});
afterEach(() => {
  act(() => root.unmount());
  page.remove();
});

const show = (stage: OrderPageOrder["stage"], locale: LocaleCode = "ar") =>
  act(() => root.render(<Journey stage={stage} locale={locale} t={(text) => resolveI18n(text, locale)} />));
const van = () => page.querySelector(".bk-road-van");
const current = () => page.querySelector("[aria-current=step]")?.textContent;
/** The stops that open during the drive, by the words under them. */
const opening = () => [...page.querySelectorAll("li")].filter((li) => li.querySelector(".bk-road-stop")).map((li) => li.lastElementChild!.textContent);

describe("the order's way to the door", () => {
  it("stands still at the first stop for a new order", () => {
    show("placed");
    expect(current()).toContain("وصلنا");
    expect(van()).toBeNull();
    expect(opening()).toEqual([]);
  });

  it("drives to where the order is, and no further", () => {
    show("shipped", "en");
    expect(current()).toContain("On the way");
    expect(van()).not.toBeNull();
    expect(opening()).toEqual(["Confirmed", "On the way"]);
  });

  it("goes on from there when the order is delivered while the page is open", () => {
    show("shipped", "en");
    show("delivered", "en");
    expect(opening()).toEqual(["Delivered"]);
    expect(page.querySelector("li:last-child .bk-road-door")).not.toBeNull();
  });

  it.each([["ar", true], ["ku", true], ["en", false]] as const)("in %s the truck and the van face the house", (locale, fromTheRight) => {
    show("shipped", locale);
    const truck = [...page.querySelectorAll(".material-symbols-outlined")].find((icon) => icon.textContent === "local_shipping")!;
    for (const part of [truck, van()!.closest("[aria-hidden]")!]) expect(part.classList.contains("-scale-x-100")).toBe(fromTheRight);
  });

  it("shows no way for an order that has left it", () => {
    show("cancelled");
    expect(page.innerHTML).toBe("");
  });
});
