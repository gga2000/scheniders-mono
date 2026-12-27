import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { OrdersNarrowing } from "@/hooks/use-orders-narrowing";
import type { PrimeQueueTab } from "@/hooks/use-prime-queue-tabs";
import { ORDER_CHIP_IDS, type OrderChipCounts } from "@/lib/orders/order-chips";
import type { Order, OrderFilters } from "@/types/order";

const H = vi.hoisted(() => ({ ctx: {} as Record<string, unknown>, queues: [] as unknown[] }));

vi.mock("@/components/providers/orders-provider", () => ({ useOrdersContext: () => H.ctx }));
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (key: string, vars?: Record<string, unknown>) => (vars ? `${key} ${Object.values(vars).join("/")}` : key), language: "ar" }),
    useTextDir: () => "rtl",
}));
vi.mock("@/hooks/use-prime-queue-tabs", () => ({ usePrimeQueueTabs: () => H.queues }));
vi.mock("@/app/fonts/baloo", () => ({ balooArabic: { variable: "" } }));

import { useOrderStore } from "@/store/use-order-store";
import { OrdersHeader } from "./orders-header";

vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} });
Element.prototype.scrollTo = vi.fn();

const NO_ORDERS = Object.fromEntries(ORDER_CHIP_IDS.map((id) => [id, 0])) as OrderChipCounts;
interface Search { active: boolean; orders: Order[]; pending: boolean; failure: "network" | "server" | null; retry: () => void }
const NO_SEARCH: Search = { active: false, orders: [], pending: false, failure: null, retry: vi.fn() };

interface Shown {
    filters?: Partial<OrderFilters>;
    counts?: Partial<OrderChipCounts>;
    search?: Partial<Search>;
    listed?: number | null;
    countsHidden?: boolean;
    narrowing?: OrdersNarrowing[];
    opening?: boolean;
}

function show({ filters = {}, counts = {}, search = {}, listed = 7, countsHidden = false, narrowing = [], opening = false }: Shown = {}) {
    const setFilters = vi.fn();
    const onOpenTools = vi.fn();
    H.ctx = { filters: { status: "all", ...filters }, setFilters, statusCounts: { ...NO_ORDERS, ...counts }, orderSearch: { ...NO_SEARCH, ...search } };
    render(<OrdersHeader listed={listed} countsHidden={countsHidden} narrowing={narrowing} opening={opening} onOpenTools={onOpenTools} />);
    /** What the last change makes of these filters. */
    const changed = (from: Partial<OrderFilters> = {}) => (setFilters.mock.lastCall as [(prev: Partial<OrderFilters>) => Partial<OrderFilters>])[0](from);
    return { setFilters, onOpenTools, changed };
}

const tabs = () => screen.getAllByRole("button").filter((button) => button.dataset.chip).map(({ dataset }) => dataset.chip);
const tab = (id: string) => screen.getAllByRole("button").find(({ dataset }) => dataset.chip === id) as HTMLElement;
const field = () => screen.getByRole("textbox") as HTMLInputElement;

beforeEach(() => {
    H.queues = [];
    act(() => useOrderStore.getState().setLocalSearchQuery(""));
});
afterEach(cleanup);

describe("the phone's status row", () => {
    it("keeps the everyday tabs, and the rest only while they hold orders", () => {
        show({ counts: { new: 3 } });
        const everyday = tabs();
        expect(everyday).toContain("new");
        expect(everyday).not.toContain("rejected");
        cleanup();
        show({ counts: { new: 3, rejected: 1 } });
        expect(tabs()).toEqual(ORDER_CHIP_IDS.filter((id) => everyday.includes(id) || id === "rejected"));
    });

    it("holds every tab while the page opens, for the first text to name the ones with orders", () => {
        show({ counts: { new: 3 }, opening: true });
        expect(tabs()).toEqual([...ORDER_CHIP_IDS]);
        expect(ORDER_CHIP_IDS.map((id) => tab(id).dataset.row)).toEqual(ORDER_CHIP_IDS.map((id) => `tab-${id}`));
        expect(tab("new").textContent).not.toContain("3");
        expect(tab("rejected").className).toContain("not-data-filled:hidden");
        expect(tab("new").className).not.toContain("not-data-filled:hidden");
    });

    it("shows a number only when it is the length of the list the tab opens", () => {
        show({ counts: { new: 3 } });
        expect(tab("new").textContent).toContain("3");
        cleanup();
        show({ counts: { new: 3 }, countsHidden: true });
        expect(tab("new").textContent).not.toContain("3");
    });

    it("a tab shows its status, and lets go of the stuck parcels", () => {
        act(() => useOrderStore.getState().setFilterStuckTransit(true));
        const { changed } = show({ filters: { status: "in_transit" } });
        fireEvent.click(tab("new"));
        expect(changed({ status: "in_transit", city: "بغداد" })).toEqual({ status: "new", city: "بغداد" });
        expect(useOrderStore.getState().filterStuckTransit).toBe(false);
        fireEvent.click(tab("all"));
        expect(changed({ status: "in_transit" })).toEqual({ status: undefined });
    });

    it("a status without a tab of its own, asked for by a link, is in the row while it is on", () => {
        show({ filters: { status: "return_pending" } });
        expect(tabs().slice(0, 2)).toEqual(["all", "return_pending"]);
        expect(tab("return_pending").getAttribute("aria-pressed")).toBe("true");
    });

    it("the Prime queues sit after the abandoned carts, and an open one is the tab that is on", () => {
        const toggle = vi.fn();
        H.queues = [{ id: "fix", on: true, waiting: 2, toggle }, { id: "back", on: false, waiting: null, toggle: vi.fn() }] satisfies PrimeQueueTab[];
        show();
        const row = tabs();
        expect(row.slice(row.indexOf("pending_checkout"), row.indexOf("pending_checkout") + 3)).toEqual(["pending_checkout", "prime_fix", "prime_back"]);
        expect(tab("prime_fix").getAttribute("aria-pressed")).toBe("true");
        expect(tab("all").getAttribute("aria-pressed")).toBe("false");
        fireEvent.click(tab("prime_fix"));
        expect(toggle).toHaveBeenCalledOnce();
    });
});

describe("the phone's order search", () => {
    it("puts a way out where the days and the tools were, and drops the search with it", () => {
        const { changed } = show();
        expect(screen.getByRole("button", { name: "phone.orders.tools" })).toBeTruthy();
        fireEvent.change(field(), { target: { value: "0777" } });
        expect(screen.queryByRole("button", { name: "phone.orders.tools" })).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "common.cancel" }));
        expect(field().value).toBe("");
        expect(changed({ status: "new", searchQuery: "0777" })).toEqual({ status: "new", searchQuery: undefined });
        expect(screen.getByRole("button", { name: "phone.orders.tools" })).toBeTruthy();
    });

    it("looks in every day and status, so the tabs make room for how many it found", () => {
        show({ search: { active: true }, listed: 2 });
        expect(screen.queryByTestId("phone-status-tabs")).toBeNull();
        expect(screen.getByTestId("phone-orders-found").textContent).toBe("phone.orders.found 2 phone.orders.foundIn");
        cleanup();
        show({ search: { active: true, pending: true }, listed: null });
        expect(screen.getByTestId("phone-orders-found").textContent).toContain("phone.orders.looking");
    });

    it("leaves «found nothing» to the page under it", () => {
        show({ search: { active: true }, listed: 0 });
        expect(screen.queryByTestId("phone-orders-found")).toBeNull();
    });

    it("says when it could not look, and looks again", () => {
        const retry = vi.fn();
        show({ search: { active: true, failure: "network", retry }, listed: 0 });
        expect(screen.getByRole("status").textContent).toContain("orders.ui.searchFailedOffline");
        fireEvent.click(screen.getByRole("button", { name: "orders.ui.tryAgain" }));
        expect(retry).toHaveBeenCalledOnce();
    });
});

describe("what the list is narrowed to", () => {
    const narrowed = (...ids: string[]): (OrdersNarrowing & { clear: ReturnType<typeof vi.fn> })[] => ids.map((id) => ({ id, label: `<${id}>`, clear: vi.fn() }));

    it("is named with how many orders it leaves; each pill drops its own, and the last button all of them", () => {
        const narrowing = narrowed("city", "risk");
        show({ narrowing, listed: 4 });
        const pills = screen.getByTestId("phone-orders-narrowing");
        expect(pills.textContent).toContain("phone.orders.found 4");
        fireEvent.click(screen.getByRole("button", { name: "phone.pill.drop <city>" }));
        expect(narrowing.map(({ clear }) => clear.mock.calls.length)).toEqual([1, 0]);
        fireEvent.click(screen.getByRole("button", { name: "phone.orders.dropAll" }));
        expect(narrowing.map(({ clear }) => clear.mock.calls.length)).toEqual([2, 1]);
    });

    it("leaves the count and the big way out to the page under it when nothing is left", () => {
        show({ narrowing: narrowed("city", "risk"), listed: 0 });
        expect(screen.getByTestId("phone-orders-narrowing").textContent).toBe("<city><risk>");
    });

    it("steps aside for a search, which looks past it", () => {
        show({ narrowing: narrowed("city"), search: { active: true } });
        expect(screen.queryByTestId("phone-orders-narrowing")).toBeNull();
    });
});
