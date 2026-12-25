/// <reference types="vitest/globals" />
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { FilterPreset } from "@/lib/supabase";
import { SavedViewsTabs } from "./saved-views-tabs";

// Saved views are Team's (orders.filters, plans phase 2 round 7). On Start the
// views a shop saved stay listed and can be deleted; opening one or saving a
// new one opens Team's panel.
const plan = vi.hoisted(() => ({ allowed: true, show: vi.fn() }));
vi.mock("@/hooks/use-plan-feature", () => ({
    usePlanFeature: () => ({ allowed: plan.allowed, needs: "growth", plan: plan.allowed ? "growth" : "starter" }),
}));
vi.mock("@/store/use-upgrade-store", () => ({
    useUpgradeStore: (pick: (s: { show: (feature: string) => void }) => unknown) => pick({ show: plan.show }),
}));
vi.mock("framer-motion", () => ({
    AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    motion: { div: ({ children, className }: { children: React.ReactNode; className?: string }) => <div className={className}>{children}</div> },
}));

afterEach(() => {
    cleanup();
    plan.allowed = true;
    plan.show.mockClear();
});

const preset = { id: "p1", name: "Baghdad today", filters: {} } as unknown as FilterPreset;

const open = (canDelete = true) => {
    const handlers = { canDelete: () => canDelete, onSelect: vi.fn(), onSave: vi.fn(), onDelete: vi.fn(), onClearFilter: vi.fn() };
    render(<SavedViewsTabs presets={[preset]} activePresetId={null} {...handlers} />);
    fireEvent.click(screen.getAllByRole("button")[0]);
    return handlers;
};

describe("SavedViewsTabs delete", () => {
    it("shows the bin only on a view this person may delete", () => {
        const h = open();
        const withBin = screen.getAllByRole("button").length;
        const bin = document.querySelector("button.text-rose-500");
        fireEvent.click(bin as Element);
        expect(h.onDelete).toHaveBeenCalledWith("p1");
        cleanup();
        open(false);
        expect(document.querySelector("button.text-rose-500")).toBeNull();
        expect(screen.getAllByRole("button")).toHaveLength(withBin - 1);
    });
});

describe("SavedViewsTabs plan lock", () => {
    it("Team: a view opens and saving asks for a name, with no lock", () => {
        const h = open();
        expect(screen.queryAllByTestId("plan-tab-lock-orders.filters")).toHaveLength(0);
        fireEvent.click(screen.getByText("Baghdad today"));
        expect(h.onSelect).toHaveBeenCalledWith("p1");
        expect(plan.show).not.toHaveBeenCalled();
    });

    it("Start: opening a view or saving one opens Team's panel", () => {
        plan.allowed = false;
        const h = open();
        expect(screen.getAllByTestId("plan-tab-lock-orders.filters").length).toBeGreaterThanOrEqual(2);
        fireEvent.click(screen.getByText("Baghdad today"));
        expect(h.onSelect).not.toHaveBeenCalled();
        expect(plan.show).toHaveBeenCalledWith("orders.filters");

        fireEvent.click(screen.getAllByRole("button")[0]);
        fireEvent.click(screen.getByTestId("saved-views-save"));
        expect(screen.queryByRole("textbox")).toBeNull();
        expect(plan.show).toHaveBeenCalledTimes(2);
    });

    it("Start: a saved view can still be deleted, and «All orders» still clears", () => {
        plan.allowed = false;
        const h = open();
        const row = screen.getByText("Baghdad today").closest("div.group") as HTMLElement;
        const buttons = row.querySelectorAll("button");
        fireEvent.click(buttons[buttons.length - 1]);
        expect(h.onDelete).toHaveBeenCalledWith("p1");

        // The menu stays open after a delete; «All orders» is its first item.
        fireEvent.click(screen.getAllByRole("button")[1]);
        expect(h.onClearFilter).toHaveBeenCalled();
        expect(plan.show).not.toHaveBeenCalled();
    });
});

describe("SavedViewsTabs button", () => {
    const handlers = () => ({ canDelete: () => true, onSelect: vi.fn(), onSave: vi.fn(), onDelete: vi.fn(), onClearFilter: vi.fn() });

    it("is an icon: no words on it, its name says what it is (Ali 12-13)", () => {
        render(<SavedViewsTabs presets={[preset]} activePresetId={null} {...handlers()} />);
        const button = screen.getByTestId("saved-views-button");
        expect(button.textContent).toBe("");
        expect(button.getAttribute("aria-label")).toBe("orders.views.title");
        expect(button.getAttribute("aria-expanded")).toBe("false");
    });

    it("names the picked saved view on hover", () => {
        render(<SavedViewsTabs presets={[preset]} activePresetId="p1" {...handlers()} />);
        const button = screen.getByTestId("saved-views-button");
        expect(button.getAttribute("title")).toBe("orders.views.title · Baghdad today");
        expect(button.querySelector("svg")?.getAttribute("class")).toContain("fill-amber-500");
    });
});
