import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { TrialReportFacts } from "@scheniders/shared/trial-report";

/*
 * The merchant's trial report (Ali's vote, 24 Dec): what the shop got first,
 * the price last in one line, the money lines and the cost's parts behind
 * «التفاصيل». It hides what is 0, hides money until the merchant shows it, and
 * never says money was "saved".
 */

const state = vi.hoisted(() => ({ language: "ar" as "ar" | "en", revealed: false }));

vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (k: string) => k, language: state.language }),
    useTextDir: () => (state.language === "ar" ? "rtl" : "ltr"),
}));
vi.mock("@/components/providers/financial-visibility-provider", () => ({
    useFinancialVisibility: () => ({ revealed: state.revealed, canReveal: true, toggle: () => {} }),
}));

/** jsdom has none; the chart draws once it knows its size. */
vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });

const { TrialReportCard } = await import("./trial-report-card");
type TrialReportPay = import("./trial-report-card").TrialReportPay;

const facts = (extra: Partial<TrialReportFacts> = {}): TrialReportFacts => ({
    from_day: "2026-11-12",
    to_day: "2026-11-16",
    days: 5,
    elapsed_days: 5,
    trial_ends_at: "2026-11-19T09:00:00+00:00",
    ended: false,
    plan: "starter",
    orders: 23,
    delivered: 14,
    sales_iqd: 420_000,
    profit_iqd: 96_000,
    missing_cost_units: 0,
    with_courier_iqd: 210_000,
    with_courier_orders: 7,
    shield_flagged: 3,
    whatsapp_utility: 40,
    whatsapp_marketing: 5,
    prices: { plan_month_iqd: 9_000, per_delivered_iqd: 55, whatsapp_utility_iqd: 30, whatsapp_marketing_iqd: 80 },
    by_day: [
        { day: "2026-11-12", orders: 1 },
        { day: "2026-11-13", orders: 3 },
        { day: "2026-11-14", orders: 5 },
        { day: "2026-11-15", orders: 8 },
        { day: "2026-11-16", orders: 6 },
    ],
    customers: 19,
    repeats_stopped: 1,
    visitors: 240,
    products: 12,
    extra_days: null,
    ...extra,
});

const show = (f = facts(), pay: TrialReportPay = "go", onHide: (() => void) | null = vi.fn()) =>
    render(<TrialReportCard facts={f} pay={pay} onHide={onHide} />);
const open = () => fireEvent.click(screen.getByRole("button", { name: "value.details" }));

beforeEach(() => {
    state.language = "ar";
    state.revealed = false;
});
afterEach(cleanup);

describe("the trial report card", () => {
    it("says first what the shop got: its orders, its customers and what Fermi caught", () => {
        show();
        const card = screen.getByTestId("trial-report-card");
        expect(card.textContent).toContain("value.title.week");
        expect(card.textContent).toContain("من 12 تشرين الثاني لليوم (5 أيام)");
        expect(screen.getByTestId("trial-report-orders").textContent).toBe("value.orders23");
        expect(screen.getByTestId("trial-report-customers").textContent).toBe("value.customers19");
        // 3 from Shield and 1 repeat order that was not sent twice.
        expect(screen.getByTestId("trial-report-caught").textContent).toBe("value.caught4");
        expect(card.textContent).not.toMatch(/وفّر|وفر/);
        // A longer trial is not a week.
        cleanup();
        show(facts({ days: 10 }));
        expect(screen.getByTestId("trial-report-card").textContent).toContain("value.title.trial");
    });

    it("says the price last, in one line, with the one way to it", () => {
        show();
        const price = screen.getByTestId("trial-report-price");
        expect(price.textContent).toBe("value.price تقريباً 23,220 د.ع");
        expect(screen.getByTestId("trial-report-orders").compareDocumentPosition(price) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(screen.getByRole("link", { name: "value.continue" }).getAttribute("href")).toBe("/settings?section=billing&pay=1");
    });

    it("asks for nothing when the wallet covers it, and says no price where the shop pays elsewhere", () => {
        show(facts(), "covered");
        expect(screen.getByTestId("trial-report-price").textContent).toBe("value.covered");
        expect(screen.queryByRole("link", { name: "value.continue" })).toBeNull();
        cleanup();
        show(facts(), null);
        expect(screen.queryByTestId("trial-report-price")).toBeNull();
        expect(screen.queryByRole("link", { name: "value.continue" })).toBeNull();
    });

    it("keeps the money and the cost's parts behind the details, in the WhatsApp copy's words", () => {
        show();
        expect(screen.queryByTestId("trial-report-details")).toBeNull();
        open();
        expect(screen.getByTestId("trial-report-delivered").textContent).toBe("الواصل14");
        expect(screen.getByTestId("trial-report-shield").textContent).toBe("Shield نبّه على3");
        // The orders are the big number already.
        expect(screen.getAllByTestId("trial-report-orders")).toHaveLength(1);
        const cost = screen.getByTestId("trial-report-cost");
        expect(cost.textContent).toContain("كلفتك الشهرية المتوقعة بهالحجم: تقريباً 23,220 د.ع");
        expect(cost.textContent).toContain("الباقة 9,000 + 55 × 84 طلب واصل + رسائل 9,600");
    });

    it("hides money until the merchant shows it, like every money figure on Home", () => {
        show();
        open();
        expect(screen.getByTestId("trial-report-with_courier").textContent).toContain("••••••");
        expect(screen.getByTestId("trial-report-profit").textContent).toContain("••••••");
        cleanup();
        state.revealed = true;
        show();
        open();
        expect(screen.getByTestId("trial-report-with_courier").textContent).toContain("210,000");
        expect(screen.getByTestId("trial-report-profit").textContent).toContain("96,000");
    });

    it("leaves out what is 0", () => {
        show(facts({ delivered: 0, shield_flagged: 0, repeats_stopped: 0, with_courier_iqd: 0 }));
        expect(screen.queryByTestId("trial-report-caught")).toBeNull();
        open();
        expect(screen.queryByTestId("trial-report-delivered")).toBeNull();
        expect(screen.queryByTestId("trial-report-shield")).toBeNull();
        expect(screen.queryByTestId("trial-report-with_courier")).toBeNull();
    });

    it("hides for the day when closed; beside the lock it stays", () => {
        const onHide = vi.fn();
        show(facts(), "go", onHide);
        fireEvent.click(screen.getByRole("button", { name: "trialReport.hideToday" }));
        expect(onHide).toHaveBeenCalledTimes(1);
        cleanup();
        show(facts(), null, null);
        expect(screen.queryByRole("button", { name: "trialReport.hideToday" })).toBeNull();
    });

    it("reads in English for a merchant who uses the app in English", () => {
        state.language = "en";
        show();
        expect(screen.getByTestId("trial-report-card").textContent).toContain("From 12 Nov to today (5 days)");
        open();
        expect(screen.getByTestId("trial-report-cost").textContent).toContain("Your expected monthly cost at this size: about 23,220 IQD");
    });
});
