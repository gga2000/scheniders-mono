// @vitest-environment jsdom
// On the home page the bars of Livery and Night desk have no ground of their
// own until the page moves. Under a finger that ground fades in; a page that
// opens further down, as on the way back from a product, has it at once, or
// its photos would show through the shop's name for a moment.

import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ClientSectionContext } from "../../_types";
import { StoreBaseProvider } from "../../helpers/store-context";
import siteHeader from "../../site_header";
import { LiveryHeader } from "./livery/chrome.client";
import { NightHeader } from "./nightdesk/chrome.client";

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
