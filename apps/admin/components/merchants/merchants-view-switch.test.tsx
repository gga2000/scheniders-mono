// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useAdminStore } from "@/store/use-admin-store";
import { MerchantsViewSwitch } from "./merchants-view-switch";

/*
 * Subscriptions has two buttons, one per look, so Cards and Sheet sit in the row
 * with the other views instead of hiding in a switch inside one button.
 */
beforeEach(() => {
  useAdminStore.setState({ viewMode: "cards", subscriptionsLook: "cards" });
});
afterEach(cleanup);

describe("the Merchants view switch", () => {
  it("has a button for each Subscriptions look, next to the other views", () => {
    render(createElement(MerchantsViewSwitch));
    expect(screen.getAllByRole("button")).toHaveLength(7);
    expect(screen.getByRole("button", { name: "Subscription cards view" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Subscription sheet view" })).toBeTruthy();
  });

  it("opens Subscriptions in the look of the button pressed, and marks only that one", () => {
    render(createElement(MerchantsViewSwitch));
    fireEvent.click(screen.getByRole("button", { name: "Subscription sheet view" }));
    expect(useAdminStore.getState().viewMode).toBe("subscriptions");
    expect(useAdminStore.getState().subscriptionsLook).toBe("sheet");
    expect(screen.getByRole("button", { name: "Subscription sheet view" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Subscription cards view" }).getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByRole("button", { name: "Cards view" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("marks the Merchants Cards button, not Subscription cards, while Merchants cards show", () => {
    render(createElement(MerchantsViewSwitch));
    expect(screen.getByRole("button", { name: "Cards view" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Subscription cards view" }).getAttribute("aria-pressed")).toBe("false");
  });
});
