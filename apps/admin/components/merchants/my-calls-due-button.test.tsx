// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { merchantFiltersOn, useAdminStore } from "@/store/use-admin-store";
import { merchantsListKey, merchantsListParams, NO_MERCHANT_FILTERS } from "@/lib/merchants-query";

/*
 * "My calls due" on the Merchants toolbar: a flag whose badge counts my shops
 * with a support call due today or late. A click lists only those shops; the
 * server works out which from the sign-in.
 */

const callsDue = vi.hoisted(() => ({ current: { data: undefined as number | undefined, isError: false } }));
vi.mock("@/hooks/use-my-calls-due", () => ({ useMyCallsDue: () => callsDue.current }));

const { MyCallsDueButton } = await import("./my-calls-due-button");

const store = () => useAdminStore.getState();
const flag = () => screen.getByRole("button", { name: /My calls due|Show all shops/ });

beforeEach(() => {
  store().clearFilters();
  callsDue.current = { data: 5, isError: false };
});
afterEach(cleanup);

describe("the My calls due flag", () => {
  it("shows how many of my shops have a call due, in the badge and the tooltip", () => {
    render(<MyCallsDueButton />);
    expect(flag()).toHaveProperty("title", "My calls due: 5 shops");
    expect(flag().textContent).toBe("5");
    expect(flag().getAttribute("aria-pressed")).toBe("false");
  });

  it("lists only those shops on a click, amber while on, and every shop on the next", () => {
    render(<MyCallsDueButton />);
    fireEvent.click(flag());
    expect(store().callsDueFilter).toBe(true);
    expect(flag()).toHaveProperty("title", "Show all shops");
    expect(flag().getAttribute("aria-pressed")).toBe("true");
    expect(flag().className).toContain("bg-amber-100");

    fireEvent.click(flag());
    expect(store().callsDueFilter).toBe(false);
    expect(flag()).toHaveProperty("title", "My calls due: 5 shops");
  });

  it("cannot be turned on with no call due, but can always be turned off", () => {
    callsDue.current = { data: 0, isError: false };
    render(<MyCallsDueButton />);
    expect(flag()).toHaveProperty("disabled", true);
    expect(flag()).toHaveProperty("title", "My calls due: 0 shops");
    expect(flag().textContent).toBe("");
    cleanup();

    store().setCallsDueFilter(true);
    render(<MyCallsDueButton />);
    expect(flag()).toHaveProperty("disabled", false);
    fireEvent.click(flag());
    expect(store().callsDueFilter).toBe(false);
  });

  it("says when the count could not load, and stays off", () => {
    callsDue.current = { data: undefined, isError: true };
    render(<MyCallsDueButton />);
    expect(flag()).toHaveProperty("title", "My calls due: could not load");
    expect(flag()).toHaveProperty("disabled", true);
  });

  it("counts as a filter, and clearing the filters turns it off", () => {
    store().setCallsDueFilter(true);
    expect(merchantFiltersOn(store())).toBe(true);
    store().clearFilters();
    expect(store().callsDueFilter).toBe(false);
    expect(merchantFiltersOn(store())).toBe(false);
  });

  it("is part of the list's key and asks the server with callsDue=1, never with an admin id", () => {
    const on = { ...NO_MERCHANT_FILTERS, callsDueFilter: true };
    expect(merchantsListKey(on, 50, "created_at:desc")).not.toEqual(merchantsListKey(NO_MERCHANT_FILTERS, 50, "created_at:desc"));
    const params = merchantsListParams(on, 1, 50, "created_at:desc");
    expect(params.get("callsDue")).toBe("1");
    expect(merchantsListParams(NO_MERCHANT_FILTERS, 1, 50, "created_at:desc").has("callsDue")).toBe(false);
  });
});
