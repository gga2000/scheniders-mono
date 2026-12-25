/// <reference types="vitest/globals" />
// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";
import { LanguageProvider } from "@/components/providers/language-provider";
import { StickyFilterBar } from "./sticky-filter-bar";

// The filter panel and the returns, duplicates and risk filters are Team's
// (orders.filters, plans phase 2 round 7).
const plan = vi.hoisted(() => ({ allowed: true, show: vi.fn() }));
vi.mock("@/hooks/use-plan-feature", () => ({
    usePlanFeature: () => ({ allowed: plan.allowed, needs: "growth", plan: plan.allowed ? "growth" : "starter" }),
}));
vi.mock("@/store/use-upgrade-store", () => ({
    useUpgradeStore: (pick: (s: { show: (feature: string) => void }) => unknown) => pick({ show: plan.show }),
}));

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
    plan.allowed = true;
    plan.show.mockClear();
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

    it("on desktop, leaves an up/down swipe to the page, closed or open", () => {
        renderBar();
        expect(row()?.className).not.toMatch(/\bsnap-x\b/);
        // Closed: nothing in it scrolls sideways.
        for (const el of [row(), ...(row()?.querySelectorAll("*") ?? [])]) {
            expect(el?.getAttribute("class") ?? "").not.toMatch(/\boverflow-x-auto\b/);
        }
        const swipe = new WheelEvent("wheel", { deltaY: 120, bubbles: true, cancelable: true });
        row()?.querySelector('[data-chip="all"]')?.dispatchEvent(swipe);
        expect(swipe.defaultPrevented).toBe(false);
        // Open: the row swipes sideways, natively, and still no wheel is taken.
        fireEvent.click(screen.getByTestId("status-more"));
        const swipeOpen = new WheelEvent("wheel", { deltaY: 120, bubbles: true, cancelable: true });
        row()?.querySelector('[data-chip="cancelled"]')?.dispatchEvent(swipeOpen);
        expect(swipeOpen.defaultPrevented).toBe(false);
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
    // Chips in sight on the row: the ones behind «المزيد» sit in the row too, hidden.
    const onRow = () => [...row().querySelectorAll<HTMLElement>("[data-chip]")].filter((c) => !moreRow().contains(c)).map((c) => c.dataset.chip);

    it("keeps the main statuses on the row and the rest, with the tools, behind «المزيد»", () => {
        renderBar();
        expect(onRow()).toEqual(["all", "new", "contacted", "confirmed", "in_transit", "pending_checkout", "delivered", "completed"]);
        expect(moreRow().querySelector('[data-chip="cancelled"]')).not.toBeNull();
        expect(moreRow().querySelector('[data-chip="no_response"]')).not.toBeNull();
        expect(moreRow().textContent).toContain("فلتر");
        // Closed until clicked; mounted all the same.
        expect(moreRow().className).toMatch(/\bhidden\b/);
        expect(toggle().getAttribute("aria-expanded")).toBe("false");
        expect(row().className).not.toMatch(/\boverflow-x-auto\b/);
        fireEvent.click(toggle());
        expect(moreRow().className).not.toMatch(/\bhidden\b/);
        expect(toggle().getAttribute("aria-expanded")).toBe("true");
    });

    it("opens the rest to the side, in the same row, which then swipes sideways", () => {
        renderBar();
        // The rest sits right after «المزيد», inside the row.
        expect(moreRow().parentElement).toBe(row());
        expect(toggle().nextElementSibling).toBe(moreRow());
        fireEvent.click(toggle());
        expect(moreRow().className).toBe("contents");
        expect(row().className).toMatch(/\boverflow-x-auto\b/);
        // A pick keeps it open; «المزيد» closes it and the row stops scrolling.
        const cancelled = moreRow().querySelector<HTMLElement>('[data-chip="cancelled"]');
        if (cancelled) fireEvent.click(cancelled);
        expect(moreRow().className).toBe("contents");
        fireEvent.click(toggle());
        expect(moreRow().className).toMatch(/\bhidden\b/);
        expect(row().className).not.toMatch(/\boverflow-x-auto\b/);
    });

    it("moves the main chips that do not fit under «المزيد», in order, and back when there is room", () => {
        renderBar();
        // jsdom has no layout: every main chip 100 px, the toggle 80, gap 8.
        for (const box of row().children) Object.defineProperty(box, "offsetWidth", { value: 100, configurable: true });
        Object.defineProperty(toggle(), "offsetWidth", { value: 80, configurable: true });
        Object.defineProperty(row(), "clientWidth", { value: 500, configurable: true });
        act(() => resizeCallbacks.forEach((cb) => cb()));
        // 80 + 3 × 108 = 404; a fourth chip would need 512.
        expect(onRow()).toEqual(["all", "new", "contacted"]);
        const firstUnder = moreRow().querySelector<HTMLElement>("[data-chip]");
        expect(firstUnder?.dataset.chip).toBe("confirmed");

        Object.defineProperty(row(), "clientWidth", { value: 2000, configurable: true });
        act(() => resizeCallbacks.forEach((cb) => cb()));
        expect(onRow()).toHaveLength(8);
    });

    it("names the chosen status on «المزيد» when that status is behind it", () => {
        renderBar({ filters: { status: "cancelled" } });
        expect(moreRow().className).toMatch(/\bhidden\b/);
        const label = moreRow().querySelector('[data-chip="cancelled"] span')?.textContent;
        expect(label).toBeTruthy();
        expect(screen.getByTestId("status-more-pick").textContent).toContain(label);
    });

    it("names nothing while the chosen status is on the row", () => {
        renderBar({ filters: { status: "confirmed" } });
        expect(screen.queryByTestId("status-more-pick")).toBeNull();
    });

    it("phones keep one row a finger swipes, every chip in it", () => {
        renderBar({ isMobile: true });
        expect(screen.queryByTestId("status-more")).toBeNull();
        const phoneRow = document.querySelector('[data-guide="order-status-tabs"]') as HTMLElement;
        expect(phoneRow.className).toMatch(/\boverflow-x-auto\b/);
        expect(phoneRow.querySelector('[data-chip="no_response"]')).not.toBeNull();
    });
});

describe("Team's filters on Start (orders.filters)", () => {
    const risk = () => screen.getByRole("button", { name: "زباين خطرين" });

    it("Team: no lock, and the risk filter turns on", () => {
        const setFilters = vi.fn();
        renderBar({ setFilters, setFilterDuplicatesOnly: () => {} });
        fireEvent.click(screen.getByTestId("status-more"));
        expect(screen.queryAllByTestId("plan-tab-lock-orders.filters")).toHaveLength(0);
        fireEvent.click(risk());
        expect(setFilters).toHaveBeenCalledWith(expect.objectContaining({ riskLevel: "flagged" }));
        expect(plan.show).not.toHaveBeenCalled();
    });

    it("Start: filter, returns, duplicates and risk carry the lock and open Team's panel", () => {
        plan.allowed = false;
        const setFilters = vi.fn();
        const setShowFilters = vi.fn();
        const setFilterDuplicatesOnly = vi.fn();
        renderBar({ setFilters, setShowFilters, setFilterDuplicatesOnly });
        fireEvent.click(screen.getByTestId("status-more"));
        const locks = screen.getAllByTestId("plan-tab-lock-orders.filters");
        expect(locks).toHaveLength(4);
        for (const lock of locks) fireEvent.click(lock.closest("button") as HTMLButtonElement);
        expect(plan.show).toHaveBeenCalledTimes(4);
        expect(plan.show).toHaveBeenCalledWith("orders.filters");
        expect(setFilters).not.toHaveBeenCalled();
        expect(setShowFilters).not.toHaveBeenCalled();
        expect(setFilterDuplicatesOnly).not.toHaveBeenCalled();
    });

    it("Start: a filter already on still switches off (freeze, never take away)", () => {
        plan.allowed = false;
        const setFilters = vi.fn();
        renderBar({ setFilters, filters: { status: "all", riskLevel: "flagged" } });
        fireEvent.click(screen.getByTestId("status-more"));
        fireEvent.click(risk());
        expect(setFilters).toHaveBeenCalledWith(expect.objectContaining({ riskLevel: undefined }));
        expect(plan.show).not.toHaveBeenCalled();
    });

    it("Start: due today and the status chips stay open", () => {
        plan.allowed = false;
        const { setFilterDueToday } = renderBar({ dueTodayCount: 3 });
        fireEvent.click(screen.getByRole("button", { name: "مجدولة اليوم" }));
        expect(setFilterDueToday).toHaveBeenCalledWith(true);
        expect(plan.show).not.toHaveBeenCalled();
    });
});

describe("returns filter button", () => {
    it("second press shows every order again, not every order but the returns", () => {
        const setFilters = vi.fn();
        renderBar({ setFilters });
        fireEvent.click(screen.getByRole("button", { name: "الاسترجاعات" }));
        expect(setFilters).toHaveBeenLastCalledWith({ status: "all", isReturn: true });

        cleanup();
        renderBar({ setFilters, filters: { status: "all", isReturn: true } });
        fireEvent.click(screen.getByRole("button", { name: "الاسترجاعات" }));
        expect(setFilters).toHaveBeenLastCalledWith({ status: "all", isReturn: undefined });
    });
});
