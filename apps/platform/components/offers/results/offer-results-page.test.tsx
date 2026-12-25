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
    offers: [] as unknown[],
    /** Undefined while the shop's codes are still loading. */
    codes: [] as unknown[] | undefined,
    codesFailed: false,
    seesMoney: true,
}));

vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (k: string, v?: Record<string, string | number>) => (v ? `${k} ${Object.values(v).join(" ")}` : k), language: "en" }),
}));
vi.mock("@/hooks/use-products-crud", () => ({ useProductsCrud: () => ({ products: [{ id: "envoy", name: "Envoy", image_url: null, price: 30000, website_price: null }] }) }));
vi.mock("@/hooks/use-status-label", () => ({ useStatusLabel: () => (s: string) => s }));
vi.mock("@/hooks/use-offer-builder", () => ({ useBuilderOffers: () => ({ data: state.offers }), useProductGroups: () => ({ data: [] }) }));
vi.mock("@/hooks/use-offers", () => ({ useOfferDeals: () => ({ data: state.deals }), useOfferBumps: () => ({ data: [] }) }));
vi.mock("@/hooks/use-permission", () => ({ usePermission: () => ({ can: () => state.seesMoney }) }));
vi.mock("@/hooks/use-offer-codes", () => ({
    useOfferCodes: () => ({ data: state.codes, isError: state.codesFailed, refetch: state.refetch }),
    // The creators are read only for a member who may see money.
    usePartners: ({ enabled }: { enabled: boolean }) => ({ data: enabled ? [{ id: "p1", name: "Sara" }] : undefined }),
}));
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

/** 10% off for whoever has its code. */
const TEN = {
    id: "ten",
    name: "ten",
    scope_kind: "store",
    group_id: null,
    product_ids: null,
    min_subtotal_iqd: null,
    min_pieces: null,
    governorates: null,
    reward_kind: "percent",
    reward_value: 10,
    is_active: true,
    combines: true,
    starts_at: null,
    ends_at: null,
    loss_confirmed_at: null,
    access: "key",
    max_orders: null,
    once_per_phone: false,
    show_left: false,
    created_at: "2026-12-01T00:00:00Z",
};
const saved = (code: string, over: Record<string, unknown> = {}) => ({
    id: `id-${code}`,
    code,
    kind: "code",
    label: null,
    offer_id: null,
    partner_id: null,
    batch_id: null,
    landing_product_id: null,
    is_active: true,
    ends_at: null,
    max_uses: null,
    once_per_phone: true,
    created_at: "2026-12-01T00:00:00Z",
    ...over,
});
/** A batch of three one-use codes for 10% off, two of them used, a creator's ad
 *  link that only counts, and a code made in the store editor (EID20, no saved row). */
function withSavedCodes() {
    state.offers = [TEN];
    const expo = { batch_id: "b1", label: "Expo cards", max_uses: 1, offer_id: "ten" };
    state.codes = [saved("EXPO-AAA", expo), saved("EXPO-BBB", expo), saved("EXPO-CCC", expo), saved("STORY7", { kind: "link", label: "Instagram story", partner_id: "p1" })];
    const base = results();
    const code = (id: string, orders: number) => ({ ...base.sources[1], id, name: id.toUpperCase(), orders, delivered: orders, kept: orders * 1000 });
    const ten = { ...base.sources[1], kind: "offer" as const, id: "ten", name: "ten", orders: 2, delivered: 2, kept: 2000 };
    state.results = { ...base, sources: [...base.sources, ten, code("expo-aaa", 1), code("expo-ccc", 1), code("story7", 3)] };
}

beforeEach(() => {
    Object.assign(state, { results: results(), failed: false, periods: [], deals: [DEAL], offers: [], codes: [], codesFailed: false, seesMoney: true });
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

    it("shows a batch as one line with the offer it opens, and an ad link by its name", () => {
        withSavedCodes();
        render(<OfferResultsPage />);
        expect(lines().map((l) => l.dataset.testid)).toEqual(["offer-result-code-eid20", "offer-result-deal-d1", "offer-result-code-story7", "offer-result-code-expo-aaa"]);
        const batch = screen.getByTestId("offer-result-code-expo-aaa").textContent;
        expect(batch).toContain("Expo cards");
        expect(batch).toContain("offers.cd.batch 3");
        // What it gives opens a line, so it starts with a capital.
        expect(batch).toContain("Ob.reward.percent 10");
        const link = screen.getByTestId("offer-result-code-story7").textContent;
        expect(link).toContain("Instagram story");
        expect(link).toContain("offers.res.kind.link");
        expect(link).toContain("offers.cd.nothing");
        expect(link).toContain("offers.res.live");
        expect(link).not.toContain("STORY7");
    });

    it("names a code's creator only to a member who may see money", () => {
        withSavedCodes();
        const seen = render(<OfferResultsPage />);
        expect(screen.getByTestId("offer-result-code-story7").textContent).toContain("Sara");
        seen.unmount();
        state.seesMoney = false;
        render(<OfferResultsPage />);
        expect(screen.getByTestId("offer-result-code-story7").textContent).not.toContain("Sara");
    });

    it("leads from a code to where it is changed", () => {
        withSavedCodes();
        render(<OfferResultsPage />);
        const wayFrom = (line: string) => {
            fireEvent.click(screen.getByTestId(line));
            const drawer = within(screen.getByTestId("offer-result-drawer"));
            const href = drawer.getByTestId("offer-result-edit").getAttribute("href");
            fireEvent.click(drawer.getByLabelText("offers.res.d.close"));
            return href;
        };
        expect(wayFrom("offer-result-code-expo-aaa")).toBe("/offers/codes");
        expect(wayFrom("offer-result-code-eid20")).toBe("/store/edit?screen=discounts");
    });

    it("waits for the shop's codes only when an order carries one or an offer needs one", () => {
        state.codes = undefined;
        const waits = () => {
            const page = render(<OfferResultsPage />);
            const waiting = screen.queryByTestId("offer-results-table") === null;
            page.unmount();
            return waiting;
        };
        expect(waits()).toBe(true);
        state.results = { ...results(), sources: results().sources.filter((s) => s.kind !== "code") };
        expect(waits()).toBe(false);
        state.offers = [TEN];
        expect(waits()).toBe(true);
    });

    it("does not fail a shop without code orders when its codes do not load", () => {
        state.codes = undefined;
        state.codesFailed = true;
        state.results = { ...results(), sources: results().sources.filter((s) => s.kind !== "code") };
        render(<OfferResultsPage />);
        expect(screen.queryByRole("alert")).toBeNull();
        expect(lines()).toHaveLength(1);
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
