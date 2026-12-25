// @vitest-environment jsdom
// search_results_grid while the shopper types: its products show at once in
// place of the answered page, and a product opened from there is one step
// back from the same words.

import React from "react";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(window.location.search) }));

import { StoreBaseProvider } from "./helpers/store-context";
import search_results_grid from "./search_results_grid";
import { SearchResultsGridClient } from "./search_results_grid.client";
import type { Product } from "./types";

const products = ["خير فيوجن", "خير الورد", "برسيفيرون"].map(
  (name, i): Product => ({
    id: `p${i}`,
    name,
    price: 25_000,
    stock_quantity: 3,
    reserved_quantity: 0,
    is_archived: false,
    description: i === 2 ? "أخف من فيوجن" : undefined,
  }),
);

/** The page the server answered for `query`. */
function page(query: string) {
  return (
    <StoreBaseProvider base="/s/acme">
      <SearchResultsGridClient
        takesRequests
        props={search_results_grid.defaultProps}
        ctx={{
          tenant: { id: "t", business_name: "x", store_config: { contact: {} } } as never,
          runtime: {
            page_id: "search",
            breakpoint: "mobile",
            locale: "ar",
            audience_segments: [],
            ab_test_arms: {},
            now: new Date("2026-09-07T00:00:00Z"),
            ...(query ? { search_query: query } : {}),
          },
          products,
          categories: [],
        }}
      />
    </StoreBaseProvider>
  );
}

const box = () => document.querySelector<HTMLInputElement>("input[name=q]")!;
const type = (value: string) => fireEvent.change(box(), { target: { value } });
const live = () => document.querySelector("[data-live-results]")?.getAttribute("data-live-results") ?? null;
const rows = () => [...document.querySelectorAll("[data-live-results] li a")].map((a) => a.getAttribute("href"));
/** A click the page may act on, which leaves the test page where it is. */
const follow = (link: Element) => {
  document.addEventListener("click", (e) => e.preventDefault(), { once: true });
  fireEvent.click(link);
};

beforeEach(() => window.history.replaceState(null, "", "/s/acme/search?q=ورد"));
afterEach(cleanup);

describe("the results page while the shopper types", () => {
  it("shows what matches at once, and the answered page again at its own words", () => {
    render(page("ورد"));
    expect(live()).toBeNull();
    type("فيوجن");
    // The one named so, then the one that only mentions it.
    expect(rows()).toEqual(["/s/acme/products/p0", "/s/acme/products/p2"]);
    expect(document.querySelectorAll("h1")).toHaveLength(1);
    // The same words with a space after them are not a new search.
    type("ورد ");
    expect(live()).toBeNull();
    type("");
    expect(live()).toBeNull();
  });

  it("puts the words in the address when a product is opened, so the way back finds them", () => {
    const { unmount } = render(page("ورد"));
    type("خير  فيو");
    follow(document.querySelector("[data-live-results] li a")!);
    expect(new URLSearchParams(window.location.search).get("q")).toBe("خير فيو");

    // Back: the browser shows the page answered for «ورد» at this address.
    unmount();
    render(page("ورد"));
    expect(box().value).toBe("خير فيو");
    expect(rows()).toEqual(["/s/acme/products/p0"]);
  });

  it("leaves the address alone for the link to all results", () => {
    const many = Array.from({ length: 8 }, (_, i): Product => ({ ...products[0], id: `m${i}` }));
    products.push(...many);
    try {
      render(page("ورد"));
      type("فيوجن");
      const all = [...document.querySelectorAll("[data-live-results] a")].at(-1)!;
      expect(all.getAttribute("href")).toBe(`/s/acme/search?q=${encodeURIComponent("فيوجن")}`);
      follow(all);
      expect(new URLSearchParams(window.location.search).get("q")).toBe("ورد");
    } finally {
      products.splice(3);
    }
  });

  it("starts a new box from a new answer", () => {
    const { rerender } = render(page("ورد"));
    type("فيوجن");
    window.history.replaceState(null, "", "/s/acme/search?q=فيوجن");
    rerender(page("فيوجن"));
    expect(box().value).toBe("فيوجن");
    expect(live()).toBeNull();
  });

  it("keeps the letters typed before its scripts ran", async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const host = document.body.appendChild(document.createElement("div"));
    host.innerHTML = renderToString(page("ورد"));
    box().value = "برسي";
    await act(async () => {
      const root = hydrateRoot(host, page("ورد"));
      void root;
    });
    expect(box().value).toBe("برسي");
    expect(rows()).toEqual(["/s/acme/products/p2"]);
    host.remove();
  });
});
