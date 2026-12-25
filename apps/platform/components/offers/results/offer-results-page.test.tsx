/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { OfferResults } from "@/lib/offers/offer-results";

const state = vi.hoisted(() => ({
    results: null as unknown,
    failed: false,
    periods: [] as number[],
    refetch: vi.fn(),
    deals: [] as unknown[],
}));

vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (k: string, v?: Record<string, string | number>) => (v ? `${k} ${Object.values(v).join(" ")}` : k), language: "en" }),
}));
vi.mock("@/hooks/use-products-crud", () => ({ useProductsCrud: () => ({ products: [{ id: "envoy", name: "Envoy", image_url: null, price: 30000, website_price: null }] }) }));
vi.mock("@/hooks/use-status-label", () => ({ useStatusLabel: () => (s: string) => s }));
vi.mock("@/hooks/use-offer-builder", () => ({ useBuilderOffers: () => ({ data: [] }), useProductGroups: () => ({ data: [] }) }));
vi.mock("@/hooks/use-offers", () => ({ useOfferDeals: () => ({ data: state.deals }), useOfferBumps: () => ({ data: [] }) }));
vi.mock("@/hooks/use-offer-results", () => ({
    useOfferResults: (period: number) => {
        state.periods.push(period);
        return { data: state.results, isError: state.failed, isPlaceholderData: false, refetch: state.refetch };
    },
    useOfferResultDetail: () => ({
        isPending: false,
        isError: false,
        data: { daily: [], orders: [{ id: "o-1", outcome: "delivered", saved: null, kept: 6603, order_id: "4261", customer_name: "Zainab", status: "completed", created_at: "2026-12-10T10:00:00Z" }] },
    }),
}));
vi.mock("next/link", () => ({
    default: ({ href, children, ...rest }: { href: string; children: React.ReactNode } & Record<string, unknown>) => (
        <a href={href} {...rest}>
            {children}
        </a>
    ),
}));

import { OfferResultsPage } from "./offer-results-page";

const DEAL = {
    id: "d1",
    name: "deal",
    offer_product_id: "envoy",
    trigger_product_ids: [],
    trigger_category_ids: [],
    offer_price: 19000,
    window_minutes: 10,
    is_active: true,
    look: "card",
    copy: null,
    last_chance_product_id: null,
    last_chance_price: null,
    loss_confirmed_at: null,
    display_order: 0,
    starts_at: null,
    ends_at: null,
};

function results(seesCost = true): OfferResults {
    const money = (n: number) => (seesCost ? n : null);
    const g = (n: number) => ({ orders: n, delivered: n, returned: 0, cancelled: 0, open: 0, sales: n * 40000, saved: 0, kept: money(n * 1000), cost_missing: money(0), order_kept: money(n * 9000), order_kept_count: money(n) });
    const s = (kind: "deal" | "code", id: string, orders: number, kept: number, saved: number | null) => ({ kind, id, name: id.toUpperCase(), orders, delivered: orders, returned: 0, cancelled: 0, open: 0, sales: 0, saved, kept: money(kept), cost_missing: money(0) });
    return {
        can_see_cost: seesCost,
        sources: [s("deal", "d1", 5, 32015, null), s("code", "eid20", 2, 90000, 6000)],
        events: [{ kind: "deal", id: "d1", placement: "after_order", shown: 38, taken: 10 }],
        groups: { with: g(7), without: g(100) },
        daily: [],
    };
}

const lines = () => within(screen.getByTestId("offer-results-table")).getAllByTestId(/^offer-result-/);

beforeEach(() => {
    Object.assign(state, { results: results(), failed: false, periods: [], deals: [DEAL] });
    state.refetch.mockClear();
});
afterEach(cleanup);

describe("OfferResultsPage", () => {
    it("lists every offer and code, best keeper first, and sorts by orders", () => {
        render(<OfferResultsPage />);
        expect(lines().map((l) => l.dataset.testid)).toEqual(["offer-result-code-eid20", "offer-result-deal-d1"]);
        fireEvent.click(screen.getByTestId("offer-results-sort-orders"));
        expect(lines().map((l) => l.dataset.testid)).toEqual(["offer-result-deal-d1", "offer-result-code-eid20"]);
    });

    it("shows one kind at a time", () => {
        render(<OfferResultsPage />);
        fireEvent.click(screen.getByTestId("offer-results-tab-code"));
        expect(lines().map((l) => l.dataset.testid)).toEqual(["offer-result-code-eid20"]);
    });

    it("asks for the picked period", () => {
        render(<OfferResultsPage />);
        expect(state.periods.at(-1)).toBe(30);
        fireEvent.click(screen.getByTestId("offer-results-days-90"));
        expect(state.periods.at(-1)).toBe(90);
    });

    it("opens an offer's orders, each a way into the order", () => {
        render(<OfferResultsPage />);
        fireEvent.click(screen.getByTestId("offer-result-deal-d1"));
        const drawer = screen.getByTestId("offer-result-drawer");
        expect(within(drawer).getByTestId("offer-result-path").textContent).toContain("38");
        expect(within(drawer).getByTestId("offer-result-order-o-1").getAttribute("href")).toBe("/orders?order=o-1");
        fireEvent.click(within(drawer).getByLabelText("offers.res.d.close"));
        expect(screen.queryByTestId("offer-result-drawer")).toBeNull();
    });

    it("warns while few orders with an offer finished", () => {
        render(<OfferResultsPage />);
        expect(screen.getByTestId("offer-results-few").textContent).toContain("7");
    });

    it("colours the gap good or bad only once enough orders finished", () => {
        const gap = () => screen.getByTestId("offer-results-gap-kept").className;
        const lower = (r: OfferResults, n: number): OfferResults => {
            const w = r.groups.with;
            return { ...r, groups: { ...r.groups, with: { ...w, orders: n, delivered: n, order_kept_count: n, order_kept: n * 5000 } } };
        };
        state.results = lower(results(), 7);
        const few = render(<OfferResultsPage />);
        expect(gap()).not.toContain("C81E32");
        few.unmount();
        state.results = lower(results(), 40);
        render(<OfferResultsPage />);
        expect(gap()).toContain("C81E32");
    });

    it("puts the best offer on top, a way into its orders", () => {
        render(<OfferResultsPage />);
        fireEvent.click(screen.getByTestId("offer-results-best"));
        expect(screen.getByTestId("offer-result-drawer").textContent).toContain("EID20");
    });

    it("shows no kept figure anywhere to a member who may not see cost", () => {
        state.results = results(false);
        render(<OfferResultsPage />);
        expect(screen.getByTestId("offer-results-kept").textContent).toBe("7");
        expect(screen.queryByTestId("offer-results-sort-kept")).toBeNull();
        expect(screen.queryByTestId("offer-results-c-kept")).toBeNull();
    });

    it("invites a shop with nothing yet to make an offer", () => {
        state.deals = [];
        state.results = { ...results(), sources: [] };
        render(<OfferResultsPage />);
        expect(within(screen.getByTestId("offer-results-empty")).getByRole("link").getAttribute("href")).toBe("/offers/builder");
    });

    it("says so when the numbers do not load, and retries", () => {
        state.results = null;
        state.failed = true;
        render(<OfferResultsPage />);
        fireEvent.click(within(screen.getByRole("alert")).getByRole("button"));
        expect(state.refetch).toHaveBeenCalled();
    });
});
