// @vitest-environment jsdom
// StoreLink's tap feedback: product pages have no route skeleton any more, so
// this bar is what tells a shopper on a weak signal that a tap landed.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { StoreBaseProvider, StoreLink } from "./store-context";

const linkStatus = vi.hoisted(() => ({ pending: false }));

vi.mock("next/link", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/link")>();
  return { ...actual, useLinkStatus: () => linkStatus };
});

afterEach(() => {
  cleanup();
  linkStatus.pending = false;
});

function page() {
  return (
    <div data-bk-motion="auto" data-testid="tenant">
      <StoreBaseProvider base="/s/acme">
        <StoreLink href="/products/envoy">انفوي</StoreLink>
      </StoreBaseProvider>
    </div>
  );
}

function mount() {
  return render(page());
}

describe("StoreLink", () => {
  it("prefixes the store base and renders nothing extra while idle", () => {
    const { getByRole } = mount();
    const link = getByRole("link", { name: "انفوي" });
    expect(link.getAttribute("href")).toBe("/s/acme/products/envoy");
    expect(document.querySelector(".bk-nav-pending")).toBeNull();
  });

  it("shows the bar in the tenant container while its page is on the way", () => {
    const { getByTestId, getByRole, rerender } = mount();
    // The tap: Next marks this link's navigation pending.
    linkStatus.pending = true;
    rerender(page());
    const bar = document.querySelector(".bk-nav-pending");
    expect(bar).not.toBeNull();
    // In the container that carries the kit's colours and motion setting,
    // not inside the card: a transformed card would trap a fixed bar.
    expect(bar?.parentElement).toBe(getByTestId("tenant"));
    expect(getByRole("link").contains(bar)).toBe(false);
    expect(bar?.getAttribute("aria-hidden")).toBe("true");

    // The page arrived: the bar goes with the pending state.
    linkStatus.pending = false;
    rerender(page());
    expect(document.querySelector(".bk-nav-pending")).toBeNull();
  });
});
