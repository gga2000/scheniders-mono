// @vitest-environment jsdom
// The bars on top of the t2 looks. On the home page those of Livery and Night
// desk have no ground of their own until the page moves. Under a finger that
// ground fades in; a page that opens further down, as on the way back from a
// product, has it at once, or its photos would show through the shop's name
// for a moment. And the cart in every bar says how much lies in it.

import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ClientSectionContext } from "../../_types";
import { useCart } from "../../helpers/cart-store";
import { StoreBaseProvider } from "../../helpers/store-context";
import siteHeader from "../../site_header";
import { EnamelHeader } from "./enamel/chrome.client";
import { LiveryHeader } from "./livery/chrome.client";
import { NightHeader } from "./nightdesk/chrome.client";
import { VoltHeader } from "./volt/chrome.client";
import { WorkshopHeader } from "./workshop/chrome.client";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const ctx = {
  tenant: { id: "t1", business_name: "متجر دجلة" },
  runtime: { page_id: "home", locale: "ar", now: new Date("2026-12-28T09:00:00Z") },
} as unknown as ClientSectionContext;

describe.each([
  ["Livery", LiveryHeader],
  ["Night desk", NightHeader],
])("%s's bar", (_, Header) => {
  const open = (scrollY: number) => {
    vi.stubGlobal("scrollY", scrollY);
    render(
      <StoreBaseProvider base="">
        <Header props={siteHeader.defaultProps} ctx={ctx} categories={[]} />
      </StoreBaseProvider>,
    );
    const bar = document.querySelector("header") as HTMLElement;
    return {
      ground: () => (bar.dataset.bare === undefined ? "ground" : "bare"),
      fades: () => bar.className.includes("transition-colors"),
      to: (y: number) =>
        act(() => {
          vi.stubGlobal("scrollY", y);
          window.dispatchEvent(new Event("scroll"));
        }),
    };
  };

  it("gets its ground little by little when the shopper moves the page", () => {
    const bar = open(0);
    expect([bar.ground(), bar.fades()]).toEqual(["bare", true]);
    bar.to(30);
    expect([bar.ground(), bar.fades()]).toEqual(["ground", true]);
  });

  it.each([
    ["is drawn further down", 700, 700],
    ["is moved there by the browser", 0, 700],
  ])("has it at once in a page that %s, and gives it up little by little", (_scene, drawn, moved) => {
    const bar = open(drawn);
    bar.to(moved);
    expect([bar.ground(), bar.fades()]).toEqual(["ground", false]);
    for (const y of [560, 420, 280, 140, 0]) bar.to(y);
    expect([bar.ground(), bar.fades()]).toEqual(["bare", true]);
  });
});

describe.each([
  ["Volt", VoltHeader],
  ["Night desk", NightHeader],
  ["Enamel", EnamelHeader],
  ["Livery", LiveryHeader],
  ["Workshop", WorkshopHeader],
])("the cart in %s's bar", (_, Header) => {
  const cart = () => {
    render(
      <StoreBaseProvider base="">
        <Header props={siteHeader.defaultProps} ctx={ctx} categories={[]} />
      </StoreBaseProvider>,
    );
    return screen.getByRole("link", { name: /^السلة/ });
  };

  beforeEach(async () => {
    window.localStorage.clear();
    await useCart.persist.rehydrate();
    useCart.setState({ items: [] });
  });
  afterEach(() => useCart.setState({ items: [] }));

  it("is only its sign while nothing lies in it", () => {
    expect(cart().textContent).not.toMatch(/\d/);
  });

  it("shows how many things lie in it, and is still named as the cart", () => {
    useCart.setState({ items: [{ id: "p1", product_id: "p1", variant_id: null, name: "سماعة", price: 25_000, quantity: 3, image_url: null }] });
    const link = cart();
    expect(link.textContent).toContain("3");
    expect(link.getAttribute("aria-label") ?? link.textContent).toMatch(/^السلة.*3/);
  });
});
