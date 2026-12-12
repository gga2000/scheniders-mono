import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

/* Start sees the last 7 days on Home (analytics.history): 30 days and All carry the lock. */

const state = vi.hoisted(() => ({ allowed: false, show: vi.fn() }));

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k, language: "en" }), useTextDir: () => "ltr" }));
vi.mock("@/hooks/use-plan-feature", () => ({
    usePlanFeature: () => ({ allowed: state.allowed, needs: "growth", plan: "starter" }),
}));
vi.mock("@/hooks/use-play-app", () => ({ usePlayApp: () => false }));
vi.mock("@/store/use-upgrade-store", () => ({
    useUpgradeStore: (pick: (s: { show: (feature: string) => void }) => unknown) => pick({ show: state.show }),
}));

const { DateRangeFilter } = await import("./date-range-filter");

beforeEach(() => {
    state.allowed = false;
    state.show.mockReset();
});
afterEach(cleanup);

describe("DateRangeFilter", () => {
    it("on Start picks today and 7 days, and opens the upgrade panel for older periods", () => {
        const onChange = vi.fn();
        render(<DateRangeFilter value="7d" onChange={onChange} />);
        fireEvent.click(screen.getByText("dashboard.dateRange.today"));
        expect(onChange).toHaveBeenCalledWith("today");
        fireEvent.click(screen.getByText("dashboard.dateRange.30d"));
        fireEvent.click(screen.getByText("dashboard.dateRange.all"));
        expect(onChange).toHaveBeenCalledTimes(1);
        expect(state.show).toHaveBeenCalledTimes(2);
        expect(screen.getAllByTestId("plan-tab-lock-analytics.history")).toHaveLength(2);
    });

    it("on Team picks every period, with no lock", () => {
        state.allowed = true;
        const onChange = vi.fn();
        render(<DateRangeFilter value="7d" onChange={onChange} />);
        fireEvent.click(screen.getByText("dashboard.dateRange.all"));
        expect(onChange).toHaveBeenCalledWith("all");
        expect(screen.queryByTestId("plan-tab-lock-analytics.history")).toBeNull();
    });
});
