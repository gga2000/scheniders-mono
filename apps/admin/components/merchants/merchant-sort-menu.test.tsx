// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useAdminStore } from "@/store/use-admin-store";
import { isSortableMerchantColumn } from "@/lib/merchant-sort";
import { MERCHANT_SORT_OPTIONS, MerchantSortMenu } from "./merchant-sort-menu";

/*
 * The Merchants toolbar's sort: one column and a direction for the whole list.
 * Every column it offers must be one the database can order by
 * (lib/merchant-sort.ts), or the list would fail to load.
 */

const store = () => useAdminStore.getState();

beforeEach(() => store().clearSort());
afterEach(cleanup);

function openMenu() {
  render(<MerchantSortMenu />);
  fireEvent.click(screen.getByRole("button", { name: /^Sort/ }));
}

describe("the sort menu", () => {
  it("offers only columns the list can be sorted by", () => {
    for (const option of MERCHANT_SORT_OPTIONS) expect(isSortableMerchantColumn(option.column)).toBe(true);
  });

  it("sets one column and direction, and says so on the button", () => {
    openMenu();
    fireEvent.click(screen.getByRole("button", { name: "Wallet balance, highest first" }));
    expect(store().sortConfig).toEqual([{ column: "balance", direction: "desc" }]);
    const button = screen.getByRole("button", { name: "Sort · Wallet balance, highest first" });
    expect(button.className).toContain("shadow-sm");
  });

  it("replaces a sort made from the table headers", () => {
    store().toggleSort("plan");
    store().toggleSort("status", true);
    openMenu();
    fireEvent.click(screen.getByRole("button", { name: "Date joined, oldest first" }));
    expect(store().sortConfig).toEqual([{ column: "created", direction: "asc" }]);
  });

  it("Default order clears the sort", () => {
    store().setSort("business", "asc");
    openMenu();
    fireEvent.click(screen.getByRole("button", { name: /Default order/ }));
    expect(store().sortConfig).toEqual([]);
    expect(screen.getByRole("button", { name: "Sort" })).toBeTruthy();
  });

  it("the store refuses a column the database cannot order by", () => {
    store().setSort("orders", "desc");
    expect(store().sortConfig).toEqual([]);
  });
});
