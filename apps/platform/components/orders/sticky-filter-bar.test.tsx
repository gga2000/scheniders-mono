/// <reference types="vitest/globals" />
// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";
import { LanguageProvider } from "@/components/providers/language-provider";
import { StickyFilterBar } from "./sticky-filter-bar";

// jsdom has no ResizeObserver; the desktop row re-fits its chips when it resizes.
const resizeCallbacks: (() => void)[] = [];
class FakeResizeObserver {
    private readonly callback: () => void;
    constructor(callback: ResizeObserverCallback) {
        this.callback = () => callback([], this as unknown as ResizeObserver);
        resizeCallbacks.push(this.callback);
    }
    observe() {}
    unobserve() {}
    disconnect() {
        const i = resizeCallbacks.indexOf(this.callback);
        if (i >= 0) resizeCallbacks.splice(i, 1);
    }
}
beforeEach(() => vi.stubGlobal("ResizeObserver", FakeResizeObserver));
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

const renderBar = (props: Partial<Parameters<typeof StickyFilterBar>[0]> = {}) => {
    const setFilterDueToday = vi.fn();
    render(
        <LanguageProvider>
            <StickyFilterBar
                filters={{ status: "all" }}
                setFilters={() => {}}
                statusCounts={{}}
                showFilters={false}
                setShowFilters={() => {}}
                hasActiveFilters={false}
                groupBy="none"
                setGroupBy={() => {}}
                setFilterDueToday={setFilterDueToday}
                {...props}
            />
        </LanguageProvider>,
    );
    return { setFilterDueToday };
};

describe("status row scroll snap", () => {
    const row = () => document.querySelector<HTMLElement>('[data-guide="order-status-tabs"]');

    it("never scrolls sideways on desktop, so a trackpad swipe over it moves the page", () => {
        renderBar();
        expect(row()?.className).not.toMatch(/\bsnap-x\b/);
        for (const el of [row(), ...(row()?.querySelectorAll("*") ?? [])]) {
            expect(el?.getAttribute("class") ?? "").not.toMatch(/\boverflow-x-auto\b/);
        }
        const swipe = new WheelEvent("wheel", { deltaY: 120, bubbles: true, cancelable: true });
        row()?.querySelector('[data-chip="all"]')?.dispatchEvent(swipe);
        expect(swipe.defaultPrevented).toBe(false);
    });

    it("still snaps on phones, where a finger swipes the row", () => {
        renderBar({ isMobile: true });
        expect(row()?.className).toMatch(/\bsnap-x\b/);
    });
});

describe("counts hidden", () => {
    const products = Array.from({ length: 10 }, (_, i) => ({ name: `Product ${String.fromCharCode(65 + i)}`, count: 7 + i }));

    it("renders no number in the status chips, the product chips or the overflow menu; chips stay clickable", async () => {
        const setFilters = vi.fn();
        render(
            <LanguageProvider>
                <StickyFilterBar
                    filters={{ status: "all" }}
                    setFilters={setFilters}
                    statusCounts={{ all: 12, new: 3, delivered: 9 }}
                    productsInView={products}
                    showFilters={false}
                    setShowFilters={() => {}}
                    hasActiveFilters={false}
                    groupBy="none"
                    setGroupBy={() => {}}
                    showSubFilters
                    countsHidden
                />
            </LanguageProvider>,
        );
        const chips = [...document.querySelectorAll<HTMLElement>("[data-chip]")];
        expect(chips).toHaveLength(16);
        for (const chip of chips) {
            expect(chip.textContent ?? "").not.toMatch(/\d/);
            expect(chip.hasAttribute("data-chip-count")).toBe(false);
        }
        for (const chip of document.querySelectorAll<HTMLElement>("[data-product-chip]")) {
            expect(chip.textContent?.replace(chip.dataset.productChip ?? "", "") ?? "").not.toMatch(/\d/);
        }

        const more = screen.getByText(/\+2/).closest("button");
        if (!more) throw new Error("no overflow trigger");
        fireEvent.pointerDown(more, { button: 0, ctrlKey: false, pointerType: "mouse" });
        const items = await screen.findAllByRole("menuitem");
        expect(items).toHaveLength(2);
        for (const item of items) {
            expect((item.textContent ?? "").replace(/Product [A-Z]/, "")).not.toMatch(/\d/);
        }

        fireEvent.click(chips.find((c) => c.dataset.chip === "delivered") as HTMLElement);
        expect(setFilters).toHaveBeenCalledWith(expect.objectContaining({ status: "delivered" }));
    });

    it("renders the counts as data attributes when shown", () => {
        renderBar({ statusCounts: { all: 12, delivered: 9 } });
        expect(document.querySelector<HTMLElement>('[data-chip="delivered"]')?.dataset.chipCount).toBe("9");
        expect(document.querySelector<HTMLElement>('[data-chip="all"]')?.dataset.chipCount).toBe("12");
    });

    it("holds the in-transit chip's place while its count loads, never showing a 0", () => {
        renderBar({ statusCounts: { all: 12, delivered: 9, in_transit: 0 }, transitCountPending: true });
        const transit = document.querySelector<HTMLElement>('[data-chip="in_transit"]');
        expect(transit?.hasAttribute("data-chip-count")).toBe(false);
        expect(transit?.getAttribute("aria-busy")).toBe("true");
        expect(transit?.textContent ?? "").not.toMatch(/\d/);
        // The other chips keep their numbers.
        expect(document.querySelector<HTMLElement>('[data-chip="delivered"]')?.dataset.chipCount).toBe("9");
    });

    it("keeps the due-today toggle reachable while its badge is hidden", () => {
        renderBar({ dueTodayCount: 0, dueTodayCountHidden: true });
        const chip = screen.getByRole("button", { name: "مجدولة اليوم" });
        expect(chip.querySelector('[data-badge="due-today"]')).toBeNull();
    });

    it("hides the risk badge", () => {
        renderBar({ totalRiskCount: 5, riskCountHidden: true });
        expect(document.querySelector('[data-badge="risk"]')).toBeNull();
        cleanup();
        renderBar({ totalRiskCount: 5 });
        expect(document.querySelector('[data-badge="risk"]')?.textContent).toBe("5");
    });
});

describe("due-today filter chip", () => {
    it("stays hidden while nothing has come due", () => {
        renderBar({ dueTodayCount: 0 });
        expect(screen.queryByRole("button", { name: "مجدولة اليوم" })).toBeNull();
    });

    it("shows the queue size once orders come due", () => {
        renderBar({ dueTodayCount: 4 });
        const chip = screen.getByRole("button", { name: "مجدولة اليوم" });
        expect(chip.textContent).toContain("4");
    });

    it("toggles the filter on and back off", () => {
        const { setFilterDueToday } = renderBar({ dueTodayCount: 4, filterDueToday: false });
        fireEvent.click(screen.getByRole("button", { name: "مجدولة اليوم" }));
        expect(setFilterDueToday).toHaveBeenCalledWith(true);

        cleanup();
        const second = renderBar({ dueTodayCount: 4, filterDueToday: true });
        fireEvent.click(screen.getByRole("button", { name: "مجدولة اليوم" }));
        expect(second.setFilterDueToday).toHaveBeenCalledWith(false);
    });

    it("stays reachable while on, even after the queue empties, so it can be switched off", () => {
        renderBar({ dueTodayCount: 0, filterDueToday: true });
        expect(screen.getByRole("button", { name: "مجدولة اليوم" })).toBeTruthy();
    });
});

describe("Prime queue chips slot", () => {
    it("sits right after «متروكة», and a status chip turns a Prime queue off", async () => {
        const { useOrderStore } = await import("@/store/use-order-store");
        useOrderStore.getState().setPrimeQueue("fix");
        renderBar({ afterAbandonedChips: <span data-testid="queue-slot" /> });
        const abandoned = document.querySelector('[data-chip="pending_checkout"]');
        // Each main chip sits in its own box; the queue pair's box comes next.
        expect(abandoned?.parentElement?.nextElementSibling?.firstElementChild?.getAttribute("data-testid")).toBe("queue-slot");
        // While a queue is on no status chip reads as chosen.
        expect(document.querySelector('[data-chip="all"]')?.className).not.toContain("bg-primary");
        fireEvent.click(document.querySelector('[data-chip="new"]') as HTMLElement);
        expect(useOrderStore.getState().primeQueue).toBeNull();
    });
});

describe("«المزيد» on desktop", () => {
    const row = () => document.querySelector('[data-guide="order-status-tabs"]')?.firstElementChild as HTMLElement;
    const moreRow = () => screen.getByTestId("status-more-row");
    const toggle = () => screen.getByTestId("status-more");

    it("keeps the main statuses on the row and the rest, with the tools, under «المزيد»", () => {
        renderBar();
        const onRow = [...row().querySelectorAll<HTMLElement>("[data-chip]")].map((c) => c.dataset.chip);
        expect(onRow).toEqual(["all", "new", "contacted", "confirmed", "in_transit", "pending_checkout", "delivered", "completed"]);
        expect(moreRow().querySelector('[data-chip="cancelled"]')).not.toBeNull();
        expect(moreRow().querySelector('[data-chip="no_response"]')).not.toBeNull();
        expect(moreRow().textContent).toContain("فلتر");
        // Closed until clicked; mounted all the same.
        expect(moreRow().className).toMatch(/\bhidden\b/);
        expect(toggle().getAttribute("aria-expanded")).toBe("false");
        fireEvent.click(toggle());
        expect(moreRow().className).not.toMatch(/\bhidden\b/);
        expect(toggle().getAttribute("aria-expanded")).toBe("true");
    });

    it("moves the main chips that do not fit under «المزيد», in order, and back when there is room", () => {
        renderBar();
        // jsdom has no layout: every main chip 100 px, the toggle 80, gap 8.
        for (const box of row().children) Object.defineProperty(box, "offsetWidth", { value: 100, configurable: true });
        Object.defineProperty(toggle(), "offsetWidth", { value: 80, configurable: true });
        Object.defineProperty(row(), "clientWidth", { value: 500, configurable: true });
        act(() => resizeCallbacks.forEach((cb) => cb()));
        // 80 + 3 × 108 = 404; a fourth chip would need 512.
        expect([...row().querySelectorAll<HTMLElement>("[data-chip]")].map((c) => c.dataset.chip)).toEqual(["all", "new", "contacted"]);
        const firstUnder = moreRow().querySelector<HTMLElement>("[data-chip]");
        expect(firstUnder?.dataset.chip).toBe("confirmed");

        Object.defineProperty(row(), "clientWidth", { value: 2000, configurable: true });
        act(() => resizeCallbacks.forEach((cb) => cb()));
        expect(row().querySelectorAll("[data-chip]")).toHaveLength(8);
    });

    it("stays closed when the chosen status lives under it, and the button names that status", () => {
        renderBar({ filters: { status: "cancelled" } });
        expect(moreRow().className).toMatch(/\bhidden\b/);
        expect(toggle().getAttribute("aria-expanded")).toBe("false");
        const label = moreRow().querySelector('[data-chip="cancelled"] span')?.textContent;
        expect(label).toBeTruthy();
        expect(screen.getByTestId("status-more-pick").textContent).toContain(label);
    });

    it("names nothing while the chosen status is on the row", () => {
        renderBar({ filters: { status: "confirmed" } });
        expect(screen.queryByTestId("status-more-pick")).toBeNull();
    });

    it("floats over the orders instead of pushing them down", () => {
        renderBar();
        expect(moreRow().className).toMatch(/\babsolute\b/);
        expect(moreRow().className).toMatch(/\btop-full\b/);
    });

    it("closes when a status in it is picked, but not when Group opens its own menu", () => {
        const setFilters = vi.fn();
        renderBar({ setFilters });
        fireEvent.click(toggle());
        const group = moreRow().querySelector<HTMLElement>("[aria-haspopup]");
        expect(group).not.toBeNull();
        if (group) fireEvent.click(group);
        expect(moreRow().className).not.toMatch(/\bhidden\b/);

        const cancelled = moreRow().querySelector<HTMLElement>('[data-chip="cancelled"]');
        if (cancelled) fireEvent.click(cancelled);
        expect(setFilters).toHaveBeenCalledWith(expect.objectContaining({ status: "cancelled" }));
        expect(moreRow().className).toMatch(/\bhidden\b/);
        expect(toggle().getAttribute("aria-expanded")).toBe("false");
    });

    it("closes on a click away or Escape, and stays open for a click inside", () => {
        renderBar();
        fireEvent.click(toggle());
        fireEvent.pointerDown(moreRow());
        expect(moreRow().className).not.toMatch(/\bhidden\b/);
        fireEvent.pointerDown(document.body);
        expect(moreRow().className).toMatch(/\bhidden\b/);

        fireEvent.click(toggle());
        fireEvent.keyDown(document, { key: "Escape" });
        expect(moreRow().className).toMatch(/\bhidden\b/);
    });

    it("phones keep one row a finger swipes, every chip in it", () => {
        renderBar({ isMobile: true });
        expect(screen.queryByTestId("status-more")).toBeNull();
        const phoneRow = document.querySelector('[data-guide="order-status-tabs"]') as HTMLElement;
        expect(phoneRow.className).toMatch(/\boverflow-x-auto\b/);
        expect(phoneRow.querySelector('[data-chip="no_response"]')).not.toBeNull();
    });
});
