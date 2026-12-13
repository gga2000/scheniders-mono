import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { emptyStoreConfigV2, type StoreConfigV2 } from "@scheniders/shared";

/*
 * Plans phase 2, round 3: a store editor screen behind the plan shows its
 * header and the locked card; a screen the store still runs stays open
 * under one line so it can be switched off; an open plan sees the screen.
 */

const state = vi.hoisted(() => ({ allowed: false, show: vi.fn() }));

vi.mock("@/hooks/use-plan-feature", () => ({
    usePlanFeature: () => ({ allowed: state.allowed, needs: "growth", plan: "starter" }),
}));
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (k: string) => k, language: "ar" }),
    useTextDir: () => "rtl",
}));
vi.mock("@/store/use-upgrade-store", () => ({
    useUpgradeStore: (pick: (s: { show: (feature: string) => void }) => unknown) => pick({ show: state.show }),
}));
vi.mock("@/components/plans/plan-locked-card", () => ({
    PlanLockedCard: ({ feature }: { feature: string }) => <section data-testid={`plan-locked-${feature}`} />,
}));
vi.mock("@/components/plans/plan-gate", () => ({
    PlanLockedRow: ({ feature, body }: { feature: string; body?: string }) => (
        <div data-testid={`plan-locked-row-${feature}`}>{body}</div>
    ),
}));
vi.mock("./screen-header", () => ({
    ScreenHeader: ({ setting }: { setting: string }) => <header data-testid={`screen-header-${setting}`} />,
}));

const { SettingPlanGate } = await import("./setting-plan-gate");

const fresh = (): StoreConfigV2 => emptyStoreConfigV2();

beforeEach(() => {
    state.allowed = false;
    state.show.mockReset();
});
afterEach(cleanup);

describe("SettingPlanGate", () => {
    it("shows an open screen on every plan", () => {
        render(
            <SettingPlanGate setting="shipping" config={fresh()} onClose={() => {}}>
                <p>shipping screen</p>
            </SettingPlanGate>,
        );
        expect(screen.getByText("shipping screen")).toBeTruthy();
    });

    it("shows the screen when the plan opens its tool", () => {
        state.allowed = true;
        render(
            <SettingPlanGate setting="loyalty" config={fresh()} onClose={() => {}}>
                <p>loyalty screen</p>
            </SettingPlanGate>,
        );
        expect(screen.getByText("loyalty screen")).toBeTruthy();
        expect(screen.queryByTestId("setting-locked-loyalty")).toBeNull();
    });

    it("puts the locked card under the screen's header when the plan does not open it", () => {
        render(
            <SettingPlanGate setting="loyalty" config={fresh()} onClose={() => {}}>
                <p>loyalty screen</p>
            </SettingPlanGate>,
        );
        expect(screen.queryByText("loyalty screen")).toBeNull();
        expect(screen.getByTestId("screen-header-loyalty")).toBeTruthy();
        expect(screen.getByTestId("plan-locked-loyalty.referrals")).toBeTruthy();
    });

    it("keeps a running tool reachable so it can be switched off", () => {
        const config = { ...fresh(), commerce: { loyalty: { enabled: true } } };
        render(
            <SettingPlanGate setting="loyalty" config={config} onClose={() => {}}>
                <p>loyalty screen</p>
            </SettingPlanGate>,
        );
        expect(screen.getByText("loyalty screen")).toBeTruthy();
        expect(screen.getByTestId("plan-locked-row-loyalty.referrals").textContent).toBe("gate.row.frozen");
    });
});
