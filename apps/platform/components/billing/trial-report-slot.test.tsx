import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { TrialReportFacts } from "@scheniders/shared/trial-report";

/*
 * Fermi B12 item 2: the report reaches the people the database lets read it
 * (the shop's admins and staff who may see its finances), on Home from the
 * trial's fifth day and on the trial-ended lock screen, and stays closed for
 * the rest of the day once closed. A shop with no order yet sees the way to
 * its first one instead of the bill (Ali's vote, 24 Dec).
 */

const state = vi.hoisted(() => ({
    tenant: { status: "trial", plan: "starter" } as null | { status: string; plan: string },
    canReveal: true,
    facts: undefined as undefined | Record<string, unknown>,
    asked: [] as boolean[],
    teamSize: 1 as number | null,
    playApp: false,
    billing: undefined as undefined | Record<string, unknown>,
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
vi.mock("@/hooks/use-play-app", () => ({ usePlayApp: () => state.playApp }));
vi.mock("@/hooks/use-billing-lock", () => ({ useBillingLock: (enabled: boolean) => ({ data: enabled ? state.billing : undefined }) }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k, language: "ar" }), useTextDir: () => "rtl" }));

/** jsdom has none; the chart draws once it knows its size. */
vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });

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
    prices: { plan_month_iqd: 25_000, per_delivered_iqd: 55, whatsapp_utility_iqd: 30, whatsapp_marketing_iqd: 80 },
    by_day: [
        { day: "2026-11-12", orders: 1 },
        { day: "2026-11-13", orders: 0 },
        { day: "2026-11-14", orders: 2 },
        { day: "2026-11-15", orders: 0 },
        { day: "2026-11-16", orders: 0 },
    ],
    customers: 3,
    repeats_stopped: 0,
    visitors: 40,
    products: 6,
    extra_days: null,
    ...extra,
});

const BILLING = { price_iqd: 25_000, balance_iqd: 0, can_pay: true, renewal_off: false };
/** The cards load on their own, so a shown one is waited for. */
const shown = (id: string) => screen.findByTestId(id);
const openDetails = () => fireEvent.click(screen.getByRole("button", { name: "value.details" }));

beforeEach(() => {
    state.tenant = { status: "trial", plan: "starter" };
    state.canReveal = true;
    state.facts = facts();
    state.asked = [];
    state.teamSize = 1;
    state.playApp = false;
    state.billing = BILLING;
    window.localStorage.clear();
});
afterEach(cleanup);

describe("the trial report on Home", () => {
    it("shows a shop on trial from its fifth day, not before", async () => {
        render(<TrialReportSlot place="home" />);
        await shown("trial-report-card");
        cleanup();
        state.facts = facts({ days: 4 });
        const { container } = render(<TrialReportSlot place="home" />);
        expect(container.innerHTML).toBe("");
    });

    it("leads to paying while the wallet does not cover the first month, and says so once it does", async () => {
        render(<TrialReportSlot place="home" />);
        await shown("trial-report-card");
        expect(screen.getByRole("link", { name: "value.continue" }).getAttribute("href")).toContain("pay=1");
        cleanup();
        state.billing = { ...BILLING, balance_iqd: 25_000 };
        render(<TrialReportSlot place="home" />);
        expect((await shown("trial-report-price")).textContent).toBe("value.covered");
        // Renewal switched off takes nothing by itself.
        cleanup();
        state.billing = { ...BILLING, balance_iqd: 25_000, renewal_off: true };
        render(<TrialReportSlot place="home" />);
        await shown("trial-report-card");
        expect(screen.getByRole("link", { name: "value.continue" })).toBeTruthy();
    });

    it("says no price to staff who cannot pay, or in Google Play's copy of the app", async () => {
        state.billing = { ...BILLING, balance_iqd: null, can_pay: false };
        render(<TrialReportSlot place="home" />);
        await shown("trial-report-card");
        expect(screen.queryByTestId("trial-report-price")).toBeNull();
        cleanup();
        state.billing = BILLING;
        state.playApp = true;
        render(<TrialReportSlot place="home" />);
        await shown("trial-report-card");
        expect(screen.queryByTestId("trial-report-price")).toBeNull();
        openDetails();
        expect(screen.queryByTestId("trial-stops")).toBeNull();
    });

    it("is not read for a paying shop, the house tier, or staff who may not see the shop's finances", () => {
        state.tenant = { status: "active", plan: "starter" };
        render(<TrialReportSlot place="home" />);
        state.tenant = { status: "trial", plan: "internal" };
        render(<TrialReportSlot place="home" />);
        state.tenant = { status: "trial", plan: "starter" };
        state.canReveal = false;
        const { container } = render(<TrialReportSlot place="home" />);
        expect(state.asked.every((asked) => asked === false)).toBe(true);
        expect(container.innerHTML).toBe("");
    });

    it("stays closed for the rest of the day once closed, even after the page reloads", async () => {
        render(<TrialReportSlot place="home" />);
        await shown("trial-report-card");
        fireEvent.click(screen.getByRole("button", { name: "trialReport.hideToday" }));
        expect(screen.queryByTestId("trial-report-card")).toBeNull();
        cleanup();
        const { container } = render(<TrialReportSlot place="home" />);
        expect(container.innerHTML).toBe("");
    });
});

describe("a shop with no order yet", () => {
    const none = { orders: 0, delivered: 0, sales_iqd: 0, profit_iqd: 0, customers: 0, by_day: [] };

    it("shows what is ready and the way to the first order, never the bill", async () => {
        state.facts = facts(none);
        render(<TrialReportSlot place="home" firstOrderHref="#first-customer" />);
        const card = await shown("trial-waiting-card");
        expect(card.textContent).toContain("value.ready.title");
        expect(screen.getByTestId("trial-waiting-visitors").textContent).toBe("value.visitors40");
        expect(screen.getByTestId("trial-waiting-products").textContent).toBe("value.products6");
        expect(screen.getByRole("link", { name: "value.firstOrder" }).getAttribute("href")).toBe("#first-customer");
        expect(screen.queryByTestId("trial-report-price")).toBeNull();
        expect(card.textContent).not.toMatch(/\d,\d{3}/);
    });

    it("says when the trial got days by itself, and shows which ones", async () => {
        state.facts = facts({ ...none, days: 7, elapsed_days: 6.5, trial_ends_at: new Date(Date.now() + 3.5 * 86_400_000).toISOString(), extra_days: 3 });
        render(<TrialReportSlot place="home" />);
        expect((await shown("trial-waiting-card")).textContent).toContain("value.extra.title");
        expect([...screen.getByTestId("trial-waiting-days").children].map((day) => day.textContent)).toEqual(["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"]);
    });

    it("says nothing when there is nothing to show", () => {
        state.facts = facts({ ...none, visitors: 0, products: 0 });
        const { container } = render(<TrialReportSlot place="home" />);
        expect(container.innerHTML).toBe("");
    });
});

describe("the trial report on the lock screen", () => {
    it("shows once the trial ended, with no price, no pay button and no way to hide it", async () => {
        state.facts = facts({ days: 7, ended: true });
        render(<TrialReportSlot place="lock" lockReason="trial_ended" />);
        await shown("trial-report-card");
        expect(screen.queryByRole("link", { name: "value.continue" })).toBeNull();
        expect(screen.queryByTestId("trial-report-price")).toBeNull();
        expect(screen.queryByRole("button", { name: "trialReport.hideToday" })).toBeNull();
    });

    it("is not read for a month left unpaid", () => {
        state.tenant = { status: "active", plan: "starter" };
        const { container } = render(<TrialReportSlot place="lock" lockReason="unpaid" />);
        expect(state.asked).toEqual([false]);
        expect(container.innerHTML).toBe("");
    });
});

describe("what stops on day 8 on Start (Home, from day 5, in the details)", () => {
    it("names the bot messages, the Shield catches and the team in the shop's own numbers", async () => {
        state.facts = facts({ whatsapp_utility: 42, shield_flagged: 3 });
        state.teamSize = 2;
        render(<TrialReportSlot place="home" />);
        await shown("trial-report-card");
        openDetails();
        expect(screen.getByText("gate.trial.stops")).toBeTruthy();
        expect(screen.getByTestId("trial-stops-bot")).toBeTruthy();
        expect(screen.getByTestId("trial-stops-shield")).toBeTruthy();
        expect(screen.getByTestId("trial-stops-team")).toBeTruthy();
        // Keep Team (the trial's plan) or see the plans.
        expect(screen.getByRole("link", { name: "gate.trial.stay" }).getAttribute("href")).toContain("choose=growth");
        expect(screen.getByRole("link", { name: "gate.trial.plans" })).toBeTruthy();
    });

    it("leaves out a line that is 0, and the heading when nothing would stop", async () => {
        render(<TrialReportSlot place="home" />);
        await shown("trial-report-card");
        openDetails();
        expect(screen.queryByText("gate.trial.stops")).toBeNull();
        expect(screen.queryByTestId("trial-stops-bot")).toBeNull();
        expect(screen.getByRole("link", { name: "gate.trial.stay" })).toBeTruthy();
    });

    it("is not on the lock screen", async () => {
        state.facts = facts({ days: 7, ended: true, whatsapp_utility: 42 });
        render(<TrialReportSlot place="lock" lockReason="trial_ended" />);
        await shown("trial-report-card");
        openDetails();
        expect(screen.queryByTestId("trial-stops")).toBeNull();
    });
});
