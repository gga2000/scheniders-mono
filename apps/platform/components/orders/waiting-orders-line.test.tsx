// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { LanguageProvider } from "@/components/providers/language-provider";
import { useOrderStore } from "@/store/use-order-store";
import type { OrderFilters } from "@/types/order";

const page = vi.hoisted(() => ({
    count: 3,
    filters: {} as OrderFilters,
    searching: false,
    setFilters: vi.fn(),
}));
vi.mock("@/hooks/use-waiting-before", () => ({ useWaitingBeforeCount: () => page.count }));
vi.mock("@/components/providers/orders-provider", () => ({
    useOrdersContext: () => ({ filters: page.filters, setFilters: page.setFilters, orderSearch: { active: page.searching } }),
}));

import { WaitingOrdersLine } from "./waiting-orders-line";

const line = () => screen.queryByTestId("waiting-orders-line");
const show = () => render(<LanguageProvider><WaitingOrdersLine /></LanguageProvider>);

describe("WaitingOrdersLine", () => {
    beforeEach(() => {
        Object.assign(page, { count: 3, filters: { status: "all" }, searching: false, setFilters: vi.fn() });
        useOrderStore.getState().setPrimeQueue(null);
    });
    afterEach(cleanup);

    it.each([[1, "طلب واحد ينتظرك من قبل اليوم", "شوفه"], [2, "طلبين ينتظروك من قبل اليوم", "شوفها"], [3, "3 طلبات تنتظرك من قبل اليوم", "شوفها"], [14, "14 طلب ينتظرك من قبل اليوم", "شوفها"]])("says how many wait: %i", (count, words, press) => {
        page.count = count;
        show();
        expect(line()?.textContent).toBe(words + press);
    });

    it("opens the waiting orders alone, and goes back on the second press", () => {
        const store = useOrderStore.getState();
        store.setPrimeQueue("fix");
        store.setFilterDueToday(true);
        store.setFilterDuplicatesOnly(true);
        store.setColumnFilters({ city: "بغداد" });
        show();
        fireEvent.click(line()!);
        expect(useOrderStore.getState()).toMatchObject({
            waitingBefore: true, primeQueue: null, filterDueToday: false, filterDuplicatesOnly: false, columnFilters: {},
        });
        expect(line()?.textContent).toContain("ارجع للطلبات");
        fireEvent.click(line()!);
        expect(useOrderStore.getState().waitingBefore).toBe(false);
        // The dates and the status tab the shop had are untouched.
        expect(page.setFilters).not.toHaveBeenCalled();
    });

    it("takes the risk filter off before it opens, since a filter change closes the list", () => {
        page.filters = { status: "all", riskLevel: "flagged" };
        const waitingWhenCleared: boolean[] = [];
        page.setFilters = vi.fn(() => waitingWhenCleared.push(useOrderStore.getState().waitingBefore));
        show();
        fireEvent.click(line()!);
        expect(waitingWhenCleared).toEqual([false]);
        expect(useOrderStore.getState().waitingBefore).toBe(true);
    });

    it("is not there when nothing waits, or while searching every day", () => {
        page.count = 0;
        show();
        expect(line()).toBeNull();
        cleanup();
        Object.assign(page, { count: 3, searching: true });
        show();
        expect(line()).toBeNull();
    });

    it("closes with the page, so Orders opens on today again", () => {
        useOrderStore.getState().openWaitingBefore();
        useOrderStore.getState().resetTransientState();
        expect(useOrderStore.getState().waitingBefore).toBe(false);
        useOrderStore.getState().openWaitingBefore();
        const { partialize } = useOrderStore.persist.getOptions();
        expect(partialize?.(useOrderStore.getState())).not.toHaveProperty("waitingBefore");
    });
});
