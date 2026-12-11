import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { TrialReportFacts } from "@scheniders/shared/trial-report";

/*
 * Fermi B12 item 2: the report reaches the people the database lets read it
 * (the shop's admins and staff who may see its finances), on Home from the
 * trial's fifth day and on the trial-ended lock screen, and stays closed for
 * the rest of the day once closed.
 */

const state = vi.hoisted(() => ({
    tenant: { status: "trial", plan: "starter" } as null | { status: string; plan: string },
    canReveal: true,
    facts: undefined as undefined | Record<string, unknown>,
    asked: [] as boolean[],
    teamSize: 1 as number | null,
}));

vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ tenantId: "shop-1" }) }));
vi.mock("@/hooks/use-tenant", () => ({ useTenant: () => ({ data: state.tenant }) }));
vi.mock("@/hooks/use-trial-report", () => ({
    useTrialReport: (enabled: boolean) => {
        state.asked.push(enabled);
        return { data: enabled ? state.facts : undefined };
    },
}));
vi.mock("@/components/providers/financial-visibility-provider", () => ({
    useFinancialVisibility: () => ({ revealed: false, canReveal: state.canReveal, toggle: () => {} }),
}));
vi.mock("@/hooks/use-team-size", () => ({ useTeamSize: () => state.teamSize }));
vi.mock("@/hooks/use-play-app", () => ({ usePlayApp: () => false }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k, language: "ar" }), useTextDir: () => "rtl" }));

const { TrialReportSlot } = await import("./trial-report-slot");

const facts = (extra: Partial<TrialReportFacts> = {}): TrialReportFacts => ({
    from_day: "2026-11-12",
    to_day: "2026-11-16",
    days: 5,
    elapsed_days: 5,
    trial_ends_at: "2026-11-19T09:00:00+00:00",
    ended: false,
    plan: "starter",
    orders: 3,
    delivered: 1,
    sales_iqd: 30_000,
    profit_iqd: 9_000,
    missing_cost_units: 0,
    with_courier_iqd: 0,
    with_courier_orders: 0,
    shield_flagged: 0,
    whatsapp_utility: 0,
    whatsapp_marketing: 0,
    prices: null,
    ...extra,
});

beforeEach(() => {
    state.tenant = { status: "trial", plan: "starter" };
    state.canReveal = true;
    state.facts = facts();
    state.asked = [];
    state.teamSize = 1;
    window.localStorage.clear();
});
afterEach(cleanup);

describe("the trial report on Home", () => {
    it("shows a shop on trial from its fifth day, not before", () => {
        render(<TrialReportSlot place="home" />);
        expect(screen.getByTestId("trial-report-card")).toBeTruthy();
        // Day 5 on Home: keep Team (the trial's plan) or see the plans.
        expect(screen.getByRole("link", { name: "gate.trial.stay" }).getAttribute("href")).toContain("choose=growth");
        expect(screen.getByRole("link", { name: "gate.trial.plans" })).toBeTruthy();
        expect(screen.queryByRole("link", { name: "trialReport.choosePlan" })).toBeNull();
        cleanup();
        state.facts = facts({ days: 4 });
        render(<TrialReportSlot place="home" />);
        expect(screen.queryByTestId("trial-report-card")).toBeNull();
    });

    it("is not read for a paying shop, the house tier, or staff who may not see the shop's finances", () => {
        state.tenant = { status: "active", plan: "starter" };
        render(<TrialReportSlot place="home" />);
        state.tenant = { status: "trial", plan: "internal" };
        render(<TrialReportSlot place="home" />);
        state.tenant = { status: "trial", plan: "starter" };
        state.canReveal = false;
        render(<TrialReportSlot place="home" />);
        expect(state.asked.every((asked) => asked === false)).toBe(true);
        expect(screen.queryByTestId("trial-report-card")).toBeNull();
    });

    it("stays closed for the rest of the day once closed, even after the page reloads", () => {
        render(<TrialReportSlot place="home" />);
        act(() => {
            fireEvent.click(screen.getByRole("button", { name: "trialReport.hideToday" }));
        });
        expect(screen.queryByTestId("trial-report-card")).toBeNull();
        cleanup();
        render(<TrialReportSlot place="home" />);
        expect(screen.queryByTestId("trial-report-card")).toBeNull();
    });
});

describe("the trial report on the lock screen", () => {
    it("shows once the trial ended, without a second pay button", () => {
        state.facts = facts({ days: 7, ended: true });
        render(<TrialReportSlot place="lock" lockReason="trial_ended" />);
        expect(screen.getByTestId("trial-report-card")).toBeTruthy();
        expect(screen.queryByRole("link", { name: "trialReport.choosePlan" })).toBeNull();
    });

    it("is not read for a month left unpaid", () => {
        state.tenant = { status: "active", plan: "starter" };
        render(<TrialReportSlot place="lock" lockReason="unpaid" />);
        expect(state.asked).toEqual([false]);
        expect(screen.queryByTestId("trial-report-card")).toBeNull();
    });
});

describe("what stops on day 8 on Start (Home, from day 5)", () => {
    it("names the bot messages, the Shield catches and the team in the shop's own numbers", () => {
        state.facts = facts({ whatsapp_utility: 42, shield_flagged: 3 });
        state.teamSize = 2;
        render(<TrialReportSlot place="home" />);
        expect(screen.getByText("gate.trial.stops")).toBeTruthy();
        expect(screen.getByTestId("trial-stops-bot")).toBeTruthy();
        expect(screen.getByTestId("trial-stops-shield")).toBeTruthy();
        expect(screen.getByTestId("trial-stops-team")).toBeTruthy();
    });

    it("leaves out a line that is 0, and the heading when nothing would stop", () => {
        state.facts = facts({ whatsapp_utility: 0, shield_flagged: 0 });
        state.teamSize = 1;
        render(<TrialReportSlot place="home" />);
        expect(screen.queryByText("gate.trial.stops")).toBeNull();
        expect(screen.queryByTestId("trial-stops-bot")).toBeNull();
        expect(screen.getByRole("link", { name: "gate.trial.stay" })).toBeTruthy();
    });

    it("is not on the lock screen", () => {
        state.facts = facts({ days: 7, ended: true, whatsapp_utility: 42 });
        render(<TrialReportSlot place="lock" lockReason="trial_ended" />);
        expect(screen.queryByTestId("trial-stops")).toBeNull();
    });
});
