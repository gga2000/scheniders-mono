// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

/*
 * The Subscriptions toolbar leads to the Cards and the Sheet look, ticks the shops on
 * screen (and clears them again), and exports only the shops on screen, so
 * with none on screen there is nothing to export.
 */

const download = vi.fn((ids: readonly string[]) => Promise.resolve(void ids));
vi.mock("@/lib/download-export", () => ({ downloadSelectedShops: (ids: readonly string[]) => download(ids) }));

const { useAdminStore } = await import("@/store/use-admin-store");
const { SubscriptionsToolbar } = await import("./subscriptions-toolbar");

const toolbar = (shownIds: readonly string[]) =>
  render(
    <SubscriptionsToolbar
      typed=""
      onTyped={() => {}}
      plan={null}
      onPlan={() => {}}
      shownIds={shownIds}
      total={shownIds.length}
      isFetching={false}
      onRefresh={() => {}}
    />,
  );
const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;

beforeEach(() => {
  useAdminStore.setState({ viewMode: "subscriptions", subscriptionsLook: "cards", selectedMerchants: new Set() });
  download.mockClear();
});
afterEach(cleanup);

describe("SubscriptionsToolbar", () => {
  it("opens the Cards and the Sheet look from the view buttons, with no second switch", () => {
    toolbar(["a"]);
    expect(button("Subscription cards view").getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByRole("button", { name: "Cards" })).toBeNull();

    fireEvent.click(button("Subscription sheet view"));

    expect(useAdminStore.getState().subscriptionsLook).toBe("sheet");
    expect(button("Subscription sheet view").getAttribute("aria-pressed")).toBe("true");
    expect(button("Subscription cards view").getAttribute("aria-pressed")).toBe("false");
  });

  it("ticks the shops on screen, then clears them", () => {
    toolbar(["a", "b"]);

    fireEvent.click(button("Select page"));
    expect([...useAdminStore.getState().selectedMerchants]).toEqual(["a", "b"]);

    fireEvent.click(button("Clear"));
    expect(useAdminStore.getState().selectedMerchants.size).toBe(0);
    expect(button("Select page")).toBeTruthy();
  });

  it("exports the shops on screen", () => {
    toolbar(["a", "b"]);

    fireEvent.click(button("Export these shops"));

    expect(download).toHaveBeenCalledWith(["a", "b"]);
  });

  it("keeps Export and Select page off when no shop is on screen", () => {
    toolbar([]);

    expect(button("Export these shops").disabled).toBe(true);
    expect(button("Select page").disabled).toBe(true);
  });
});

describe("SubscriptionsToolbar collapse", () => {
  afterEach(() => window.localStorage.clear());

  it("folds to one line with the count and search, remembers it, and expands again", () => {
    toolbar(["a", "b"]);

    fireEvent.click(button("Collapse the toolbar"));

    expect(window.localStorage.getItem("adminSubscriptionsToolbarCollapsed")).toBe("true");
    expect(screen.queryByRole("group", { name: "Export" })).toBeNull();
    expect(screen.getByRole("textbox", { name: "Search shops" })).toBeTruthy();
    expect(screen.getByText("shops")).toBeTruthy();

    fireEvent.click(button("Expand"));

    expect(window.localStorage.getItem("adminSubscriptionsToolbarCollapsed")).toBe("false");
    expect(screen.getByRole("group", { name: "Export" })).toBeTruthy();
  });
});
