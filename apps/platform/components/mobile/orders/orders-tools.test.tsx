import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { OrderFilters } from "@/types/order";

const H = vi.hoisted(() => ({ ctx: {} as Record<string, unknown>, allowed: true, canExport: true, stuckIds: [] as string[], showUpgrade: vi.fn() }));

vi.mock("@/components/providers/orders-provider", () => ({ useOrdersContext: () => H.ctx }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key, language: "ar" }), useTextDir: () => "rtl" }));
vi.mock("@/hooks/use-permission", () => ({ usePermission: () => ({ can: () => H.canExport }) }));
vi.mock("@/hooks/use-plan-feature", () => ({ usePlanFeature: () => ({ allowed: H.allowed }) }));
vi.mock("@/store/use-upgrade-store", () => ({ useUpgradeStore: (pick: (state: unknown) => unknown) => pick({ show: H.showUpgrade }) }));
vi.mock("@/hooks/use-stuck-in-transit", () => ({ useStuckInTransit: () => ({ stuckIds: H.stuckIds }) }));
vi.mock("@/hooks/use-auto-send", () => ({ useAutoSendSettings: () => ({ settings: { enabled: true } }) }));
vi.mock("@/hooks/use-auto-send-status", () => ({ useAutoSendStatus: () => ({ data: { problem: "wallet_empty" } }) }));
vi.mock("@/components/plans/plan-gate", () => ({ PlanTabLock: () => <span data-testid="lock" /> }));
vi.mock("@/app/fonts/baloo", () => ({ balooArabic: { variable: "" } }));
vi.mock("next/dynamic", () => ({ default: () => () => <p>auto send panel</p> }));

import { useOrderStore } from "@/store/use-order-store";
import { OrdersTools } from "./orders-tools";

vi.stubGlobal("scrollTo", () => {});

function show({ filters = {}, dueTodayCount = 2 as number | null, riskCount = 1 as number | null } = {}) {
    const setFilters = vi.fn();
    H.ctx = {
        filters: { status: "all", ...filters },
        setFilters,
        availableCities: ["بغداد", "البصرة"],
        availableProductsInView: [{ name: "عود ملكي", count: 5 }],
        adChannelSummary: { stats: [{ channel: "tiktok", label: "TikTok", orders: 3 }] },
    };
    const calls = { onClose: vi.fn(), onStockToday: vi.fn(), onExport: vi.fn() };
    render(<OrdersTools open {...calls} dueTodayCount={dueTodayCount} riskCount={riskCount} />);
    const changed = (from: Partial<OrderFilters>) => (setFilters.mock.lastCall as [(prev: Partial<OrderFilters>) => Partial<OrderFilters>])[0](from);
    return { ...calls, setFilters, changed };
}
const row = (label: string) => screen.queryAllByRole("button").find((button) => button.textContent?.startsWith(label));
const press = (label: string) => fireEvent.click(row(label) as HTMLElement);

beforeEach(() => {
    H.allowed = true;
    H.canExport = true;
    H.stuckIds = [];
    H.showUpgrade.mockClear();
});
afterEach(() => {
    cleanup();
    act(() => {
        const store = useOrderStore.getState();
        store.setFilterDueToday(false);
        store.setFilterDuplicatesOnly(false);
        store.setFilterStuckTransit(false);
    });
});

describe("the phone's order tools", () => {
    it("a pick narrows the list and puts the tools away; picked again, it lets go", () => {
        const { onClose } = show();
        press("orders.filter.dueToday");
        expect(useOrderStore.getState().filterDueToday).toBe(true);
        expect(onClose).toHaveBeenCalledOnce();
        press("orders.filter.dueToday");
        expect(useOrderStore.getState().filterDueToday).toBe(false);
    });

    it("the risky orders open in every status, as many as the number beside them", () => {
        const { changed } = show({ filters: { status: "new" } });
        expect(row("orders.filter.risk")?.textContent).toBe("orders.filter.risk1");
        press("orders.filter.risk");
        expect(changed({ status: "new", dateFrom: "2026-12-25" })).toEqual({ status: "all", dateFrom: "2026-12-25", riskLevel: "flagged" });
        expect(changed({ status: "all", riskLevel: "flagged" }).riskLevel).toBeUndefined();
    });

    it("says no number that is not the length of the list it opens", () => {
        show({ dueTodayCount: null, riskCount: null });
        expect(row("orders.filter.dueToday")?.textContent).toBe("orders.filter.dueToday");
        expect(row("orders.filter.risk")?.textContent).toBe("orders.filter.risk");
    });

    it("the stuck parcels are offered only while there are some, and open over every day", () => {
        show();
        expect(row("orders.filter.stuckTransit")).toBeUndefined();
        cleanup();
        H.stuckIds = ["a", "b"];
        const { changed } = show();
        press("orders.filter.stuckTransit");
        expect(changed({ status: "new", dateFrom: "2026-12-25", dateTo: "2026-12-25", city: "بغداد" })).toEqual({ status: "in_transit", dateFrom: undefined, dateTo: undefined, city: "بغداد" });
        expect(useOrderStore.getState().filterStuckTransit).toBe(true);
    });

    it("a city, a product or a channel is picked from what the list holds, or let go", () => {
        const picks: [string, string, Partial<OrderFilters>][] = [
            ["orders.filter.city", "البصرة", { city: "البصرة" }],
            ["orders.filter.city", "orders.filter.allCities", { city: undefined }],
            ["orders.filter.product", "عود ملكي", { product: "عود ملكي" }],
            ["orders.toolbar.channels", "TikTok", { adChannel: "tiktok" }],
        ];
        for (const [tool, choice, becomes] of picks) {
            const { changed, onClose } = show({ filters: { city: "بغداد" } });
            press(tool);
            expect(onClose).not.toHaveBeenCalled();
            press(choice);
            expect(changed({ city: "بغداد" })).toEqual({ city: "بغداد", ...becomes });
            expect(onClose).toHaveBeenCalledOnce();
            cleanup();
        }
    });

    it("on a plan without them, the team's filters open the upgrade, but one that is on can still be let go", () => {
        H.allowed = false;
        const { setFilters, changed } = show({ filters: { city: "بغداد" } });
        press("orders.filter.duplicates");
        press("orders.filter.product");
        expect(H.showUpgrade).toHaveBeenCalledTimes(2);
        expect(useOrderStore.getState().filterDuplicatesOnly).toBe(false);
        expect(setFilters).not.toHaveBeenCalled();
        press("orders.filter.city");
        press("orders.filter.allCities");
        expect(changed({ city: "بغداد" })).toEqual({ city: undefined });
    });

    it("only who may export can take the list as a file", () => {
        const { onExport } = show();
        press("phone.orders.tools.export");
        expect(onExport).toHaveBeenCalledOnce();
        cleanup();
        H.canExport = false;
        show();
        expect(row("phone.orders.tools.export")).toBeUndefined();
    });

    it("says when the automatic WhatsApp is on but nothing goes out, and opens its panel", () => {
        show();
        expect(row("orders.bot.title")?.textContent).toContain("orders.bot.state.stuck");
        press("orders.bot.title");
        expect(screen.getByText("auto send panel")).toBeTruthy();
    });
});
