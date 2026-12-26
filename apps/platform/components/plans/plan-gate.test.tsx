import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

/*
 * Phase 2 locks (Ali, 2026-12-11 "go"): a page or tab whose tool the plan
 * does not open shows the ink card or row in its place, and the tool's own
 * content is not rendered. A tab carries a small lock before the click.
 * Google Play's copy shows the lock and the tool's name only.
 */

const state = vi.hoisted(() => ({
    allowed: false,
    needs: "growth" as "growth" | "professional",
    playApp: false,
    show: vi.fn(),
}));

vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (k: string) => k, language: "ar" }),
    useTextDir: () => "rtl",
}));
vi.mock("@/hooks/use-plan-feature", () => ({
    usePlanFeature: () => ({ allowed: state.allowed, needs: state.needs, plan: "starter" }),
}));
vi.mock("@/hooks/use-play-app", () => ({ usePlayApp: () => state.playApp }));
vi.mock("@/store/use-upgrade-store", () => ({
    useUpgradeStore: (pick: (s: { show: (feature: string) => void }) => unknown) => pick({ show: state.show }),
}));
vi.mock("./plan-locked-card", () => ({
    PlanLockedCard: ({ feature }: { feature: string }) => <section data-testid={`plan-locked-${feature}`} />,
}));

const { PlanGate, PlanLockedRow, PlanLockedTile, PlanTabLock } = await import("./plan-gate");

beforeEach(() => {
    state.allowed = false;
    state.needs = "growth";
    state.playApp = false;
    state.show.mockReset();
});
afterEach(cleanup);

describe("PlanGate", () => {
    it("shows the tool when the plan opens it", () => {
        state.allowed = true;
        render(<PlanGate feature="payroll"><p>salaries</p></PlanGate>);
        expect(screen.getByText("salaries")).toBeTruthy();
        expect(screen.queryByTestId("plan-locked-payroll")).toBeNull();
    });

    it("shows the locked card in the tool's place, without the tool", () => {
        render(<PlanGate feature="payroll"><p>salaries</p></PlanGate>);
        expect(screen.getByTestId("plan-locked-payroll")).toBeTruthy();
        expect(screen.queryByText("salaries")).toBeNull();
    });

    it("as a row, opens the upgrade panel for that tool", () => {
        render(<PlanGate feature="vault.cloud" variant="row"><p>sync</p></PlanGate>);
        expect(screen.queryByText("sync")).toBeNull();
        fireEvent.click(screen.getByTestId("plan-locked-row-vault.cloud"));
        expect(state.show).toHaveBeenCalledWith("vault.cloud");
    });
});

describe("PlanLockedRow on Google Play", () => {
    it("names the tool with nothing to click and no plan", () => {
        state.playApp = true;
        render(<PlanLockedRow feature="team.roles" />);
        const row = screen.getByTestId("plan-locked-row-team.roles");
        expect(row.tagName).toBe("DIV");
        expect(row.textContent).toContain("gate.name.team.roles");
        expect(row.textContent).toContain("gate.play.body");
        expect(row.textContent).not.toContain("gate.badge");
    });
});

describe("PlanTabLock", () => {
    it("shows nothing when the plan opens the tool", () => {
        state.allowed = true;
        const { container } = render(<PlanTabLock feature="reports.full" />);
        expect(container.innerHTML).toBe("");
    });

    it("names the plan that opens it", () => {
        state.needs = "professional";
        render(<PlanTabLock feature="finance.full" />);
        expect(screen.getByTestId("plan-tab-lock-finance.full").getAttribute("title")).toBe("gate.badge.professional");
    });

    it("on Google Play says only that it is locked", () => {
        state.playApp = true;
        render(<PlanTabLock feature="finance.full" />);
        expect(screen.getByTestId("plan-tab-lock-finance.full").getAttribute("title")).toBe("gate.locked");
    });
});

describe("PlanLockedTile", () => {
    it("keeps the widget's title, says what opens, and its button opens the panel", () => {
        state.needs = "professional";
        render(<PlanLockedTile feature="analytics.pro" title="Seasons" sample="year" />);
        const tile = screen.getByTestId("plan-locked-tile-analytics.pro");
        expect(tile.textContent).toContain("Seasons");
        expect(tile.textContent).toContain("gate.tile.analytics.pro");
        expect(screen.getByText("gate.tile.sample")).toBeTruthy();
        fireEvent.click(screen.getByText("gate.tile.cta.professional"));
        expect(state.show).toHaveBeenCalledWith("analytics.pro");
    });

    it("on Google Play shows the title and the lock with no button", () => {
        state.playApp = true;
        render(<PlanLockedTile feature="analytics.history" title="Orders by hour" sample="hours" />);
        expect(screen.queryByText("gate.tile.sample")).toBeNull();
        expect(screen.queryByRole("button")).toBeNull();
        expect(screen.getByTestId("plan-locked-tile-analytics.history").textContent).toContain("gate.play.body");
    });
});

