// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useAdminStore } from "@/store/use-admin-store";
import { SavedViewsMenu } from "./saved-views-menu";

/*
 * The Merchants toolbar's bookmark: saved sets of filters. A pick puts every
 * filter of the view on the list (and takes off the ones it does not name),
 * "Save current filters" keeps the list's filters under a name, a view staff
 * made can be deleted, and the bookmark turns amber, naming the view, only
 * while the list is still filtered as the view says.
 */

const store = () => useAdminStore.getState();
const initial = useAdminStore.getState();

beforeEach(() => {
  useAdminStore.setState({ savedViews: initial.savedViews, activeViewId: initial.activeViewId });
  store().clearFilters();
});
afterEach(cleanup);

function openMenu() {
  render(<SavedViewsMenu />);
  fireEvent.click(screen.getByRole("button", { name: /^Saved views/ }));
}

describe("the saved views menu", () => {
  it("applies a view's filters and clears the rest", () => {
    store().setPlanFilter("starter");
    store().setSearchQuery("kut");
    openMenu();
    fireEvent.click(screen.getByRole("button", { name: "At Risk" }));

    const s = store();
    expect(s.healthFilter).toBe("at_risk");
    expect(s.planFilter).toBeNull();
    expect(s.searchQuery).toBe("");
    expect(s.activeViewId).toBe("default-at-risk");
    const bookmark = screen.getByRole("button", { name: "Saved views · At Risk" });
    expect(bookmark.className).toContain("amber");
  });

  it("stops naming the view once a filter is changed by hand", () => {
    openMenu();
    fireEvent.click(screen.getByRole("button", { name: "New Trials" }));
    expect(screen.getByRole("button", { name: "Saved views · New Trials" })).toBeTruthy();
    // A status pill picked by hand, outside the menu.
    act(() => store().setStatusFilter("active"));
    expect(screen.getByRole("button", { name: "Saved views" }).className).not.toContain("amber");
  });

  it("saves the current filters under a name and turns it on", () => {
    store().setCityFilter("basra");
    store().setBalanceFilter("critical");
    openMenu();
    const save = screen.getByRole("button", { name: "Save" });
    expect(save).toHaveProperty("disabled", true);
    fireEvent.change(screen.getByLabelText("Save current filters"), { target: { value: "  Basra low wallets " } });
    fireEvent.click(save);

    const made = store().savedViews.find((v) => v.name === "Basra low wallets");
    expect(made?.filters).toMatchObject({ cityFilter: "basra", balanceFilter: "critical", planFilter: null, searchQuery: "" });
    expect(made?.isDefault).toBeUndefined();
    expect(store().activeViewId).toBe(made?.id);
    expect(screen.getByRole("button", { name: "Saved views · Basra low wallets" })).toBeTruthy();
  });

  it("deletes a view staff made, and offers no delete for a built-in one", () => {
    store().addSavedView({
      id: "view-mine",
      name: "Mine",
      filters: { planFilter: "pro", statusFilter: null, cityFilter: null, balanceFilter: null, healthFilter: null },
    });
    openMenu();
    expect(screen.queryByRole("button", { name: "Delete view At Risk" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Delete view Mine" }));
    expect(store().savedViews.some((v) => v.id === "view-mine")).toBe(false);
    expect(screen.queryByRole("button", { name: "Mine" })).toBeNull();
  });

  it("All merchants clears every filter and the active view", () => {
    openMenu();
    fireEvent.click(screen.getByRole("button", { name: "Enterprise" }));
    fireEvent.click(screen.getByRole("button", { name: "Saved views · Enterprise" }));
    fireEvent.click(screen.getByRole("button", { name: "All merchants" }));
    expect(store().planFilter).toBeNull();
    expect(store().activeViewId).toBeNull();
    expect(screen.getByRole("button", { name: "Saved views" }).className).not.toContain("amber");
  });
});
