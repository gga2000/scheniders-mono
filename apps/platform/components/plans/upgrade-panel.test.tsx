import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

/*
 * The upgrade panel (Ali, 2026-12-10 "as drawn"; look 2026-12-11 "ink and
 * neon and A"): Shield's locked report keeps the customer's score and colour
 * on top, which Start sees, and names the reasons only as locked. Every
 * moment shows the price with its per-order fee, one button that starts the
 * upgrade, and «مو هسه». Google Play's copy sells nothing.
 */

const state = vi.hoisted(() => ({
    playApp: false,
    canPay: true,
    gateNumber: 0 as number | null,
    month: null as { used: number; limit: number } | null,
    push: vi.fn(),
}));

// The switches read from the database is not part of this test: as when it fails, the starting rule in code answers.
vi.mock("@/hooks/use-plan-switches", () => ({ usePlanSwitches: () => ({ data: undefined, isError: true }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: state.push }) }));
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({
        t: (k: string, p?: Record<string, unknown>) => (p ? `${k}:${JSON.stringify(p)}` : k),
        language: "ar",
    }),
    useTextDir: () => "rtl",
}));
vi.mock("@/hooks/use-tenant", () => ({ useTenant: () => ({ data: { status: "active", plan: "starter" } }) }));
vi.mock("@/hooks/use-play-app", () => ({ usePlayApp: () => state.playApp }));
vi.mock("@/hooks/use-billing-lock", () => ({ useBillingLock: () => ({ data: { locked: false, can_pay: state.canPay } }) }));
vi.mock("@/hooks/use-billing", () => ({
    usePlanLimitsList: () => ({
        data: [
            { plan: "starter", base_price_iqd: 9000, order_price_iqd: 55, max_team_members: 1 },
            { plan: "growth", base_price_iqd: 25000, order_price_iqd: 55, max_team_members: 3 },
            { plan: "professional", base_price_iqd: 89000, order_price_iqd: 40, max_team_members: 8 },
        ],
    }),
}));
vi.mock("@/hooks/use-plan-gate-numbers", () => ({ usePlanGateNumber: () => state.gateNumber }));
vi.mock("@/hooks/use-product-cap", () => ({ useProductCap: () => ({ used: 45, limit: 50 }) }));
vi.mock("@/hooks/use-plan-allowance", () => ({ usePlanAllowance: () => state.month }));

const { UpgradePanelHost } = await import("./upgrade-panel");
const { useUpgradeStore } = await import("@/store/use-upgrade-store");

beforeEach(() => {
    state.playApp = false;
    state.canPay = true;
    state.gateNumber = 0;
    state.month = null;
    state.push.mockReset();
    useUpgradeStore.getState().hide();
});
afterEach(cleanup);

const open = (...args: Parameters<ReturnType<typeof useUpgradeStore.getState>["show"]>) => {
    render(<UpgradePanelHost />);
    act(() => useUpgradeStore.getState().show(...args));
    return screen.getByTestId("upgrade-panel");
};

describe("the upgrade panel", () => {
    it("shows Shield's score and colour on top and the reasons only as locked", () => {
        const panel = open("shield.report", { score: 42, band: "red", isNew: false });
        const score = screen.getByTestId("upgrade-shield-score");
        expect(score.textContent).toContain("42/100");
        expect(score.textContent).toContain("shield.band.red");
        expect(score.textContent).toContain("gate.shield.report.yourPlan");
        expect(panel.textContent).toContain("gate.shield.report.locked");
    });

    it("names a new customer as new, not by the band", () => {
        open("shield.report", { score: 100, band: "green", isNew: true });
        const score = screen.getByTestId("upgrade-shield-score");
        // The label beside the number; the scale under it still names every band.
        expect(score.textContent).toMatch(/^100\/100shield\.band\.newgate/);
    });

    it("leaves the score out when it was opened without a customer", () => {
        open("shield.report");
        expect(screen.queryByTestId("upgrade-shield-score")).toBeNull();
    });

    it("shows the shop's own number only when it has one", () => {
        open("whatsapp.auto");
        expect(screen.queryByTestId("upgrade-own-number")).toBeNull();
        cleanup();
        state.gateNumber = 421;
        open("whatsapp.auto");
        expect(screen.getByTestId("upgrade-own-number").textContent).toContain("421");
    });

    it("a monthly allowance shows the month used against Start's number, in its own words", () => {
        state.month = { used: 10, limit: 10 };
        const panel = open("orders.screenshots");
        const count = screen.getByTestId("upgrade-month-count");
        expect(count.textContent).toContain("10/10");
        expect(count.textContent).toContain("gate.orders.screenshots.unit");
        expect(panel.textContent).toContain("gate.orders.screenshots.title");
        cleanup();
        state.month = { used: 4, limit: 4 };
        open("prime.statements");
        expect(screen.getByTestId("upgrade-month-count").textContent).toContain("4/4");
        expect(screen.getByTestId("upgrade-month-count").textContent).toContain("gate.prime.statements.unit");
    });

    it("no month count where the plan has no monthly limit", () => {
        open("orders.screenshots");
        expect(screen.queryByTestId("upgrade-month-count")).toBeNull();
        cleanup();
        state.month = { used: 3, limit: 10 };
        open("shield.report");
        expect(screen.queryByTestId("upgrade-month-count")).toBeNull();
    });

    it("shows Team's price with its per-order fee and the other tools it opens", () => {
        const panel = open("shield.report");
        const price = screen.getByTestId("upgrade-price");
        expect(price.textContent).toContain("25,000");
        expect(price.textContent).toContain('gate.price.fee:{"n":"55"}');
        expect(price.textContent).toContain("gate.price.paidNote");
        expect(panel.textContent).toContain("gate.name.whatsapp.auto");
        expect(panel.textContent).not.toContain("gate.name.shield.report");
        expect(panel.textContent).toContain('plans.people:{"count":3}');
    });

    it("starts the upgrade at once, and «مو هسه» closes it", () => {
        open("ads.meta");
        fireEvent.click(screen.getByTestId("upgrade-move"));
        expect(state.push).toHaveBeenCalledWith("/settings?section=billing&choose=growth");
        expect(useUpgradeStore.getState().feature).toBeNull();

        cleanup();
        open("ads.meta");
        fireEvent.click(screen.getByRole("button", { name: "gate.notNow" }));
        expect(useUpgradeStore.getState().feature).toBeNull();
        expect(state.push).toHaveBeenCalledTimes(1);
    });

    it("asks for the owner instead of the button when this person cannot change the plan", () => {
        state.canPay = false;
        const panel = open("ads.meta");
        expect(screen.queryByTestId("upgrade-move")).toBeNull();
        expect(panel.textContent).toContain("gate.askOwner");
    });

    it("sells nothing in Google Play's copy: a lock and the tool's name", () => {
        state.playApp = true;
        const panel = open("shield.report", { score: 42, band: "red", isNew: false });
        expect(panel.textContent).toContain("gate.name.shield.report");
        expect(screen.queryByTestId("upgrade-price")).toBeNull();
        expect(screen.queryByTestId("upgrade-move")).toBeNull();
        expect(screen.queryByTestId("upgrade-shield-score")).toBeNull();
    });
});
