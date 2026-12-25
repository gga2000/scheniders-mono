/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, cleanup, fireEvent, waitFor } from "@testing-library/react";

const state = vi.hoisted(() => ({
    can: true,
    plan: "growth" as string | null,
    playApp: false,
    deals: [] as unknown[],
    bumps: [] as unknown[],
    settings: { offers_paused: false, confirm_helper_enabled: false },
    stats: { events: [] as unknown[], lines: [] as unknown[], baseline: { closed: 0, returned: 0 }, can_see_cost: true },
    products: [] as unknown[],
    saveSettings: vi.fn(async () => {}),
    setActive: vi.fn<(v: unknown) => Promise<void>>(async () => {}),
    deleteOffer: vi.fn<(v: unknown) => Promise<void>>(async () => {}),
    insights: { later: [] as unknown[], together: [] as unknown[], quantity: [] as unknown[] },
    dismissed: new Set<string>(),
    dismiss: vi.fn<(key: string) => Promise<void>>(async () => {}),
    tiers: [] as unknown[],
    builderOffers: [] as unknown[],
    builderOrders: new Map<string, number>(),
    push: vi.fn<(href: string) => void>(),
}));

// The switches read from the database is not part of this test: as when it fails, the starting rule in code answers.
vi.mock("@/hooks/use-plan-switches", () => ({ usePlanSwitches: () => ({ data: undefined, isError: true }) }));
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (k: string, v?: Record<string, string | number>) => (v ? `${k} ${Object.values(v).join(" ")}` : k), language: "en" }),
}));
vi.mock("@/hooks/use-permission", () => ({ usePermission: () => ({ can: () => state.can }) }));
vi.mock("@/hooks/use-toast", () => ({ toast: vi.fn() }));
vi.mock("@/hooks/use-play-app", () => ({ usePlayApp: () => state.playApp }));
vi.mock("@/hooks/use-price-tests", () => ({ usePriceTests: () => ({ data: [] }) }));
vi.mock("@/hooks/use-tenant", () => ({ useTenant: () => ({ data: { plan: state.plan }, isSuccess: true }) }));
vi.mock("@/hooks/use-products-crud", () => ({ useProductsCrud: () => ({ products: state.products }) }));
vi.mock("@/hooks/use-categories-query", () => ({ useCategoriesQuery: () => ({ data: [{ id: "c1", name: "Care" }] }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: state.push }) }));
vi.mock("next/link", () => ({
    default: ({ href, children, ...rest }: { href: string; children: React.ReactNode } & Record<string, unknown>) => (
        <a href={href} {...rest}>
            {children}
        </a>
    ),
}));
vi.mock("@/hooks/use-offer-builder", () => ({
    useBuilderOffers: () => ({ data: state.builderOffers, isPending: false, isError: false, isSuccess: true }),
    useProductGroups: () => ({ data: [], isSuccess: true }),
    useBuilderOfferOrders: () => ({ data: state.builderOrders, isSuccess: true }),
}));
vi.mock("@/hooks/use-offers", () => ({
    OFFER_STATS_DAYS: 30,
    useOfferDeals: () => ({ data: state.deals, isPending: false, isError: false }),
    useOfferBumps: () => ({ data: state.bumps, isPending: false, isError: false }),
    useOfferSettings: () => ({ data: state.settings, isPending: false, isError: false, isSuccess: true }),
    useOfferStats: () => ({ data: state.stats, isPending: false }),
    useSaveOfferSettings: () => ({ mutateAsync: state.saveSettings, isPending: false }),
    useSetOfferActive: () => ({ mutateAsync: state.setActive, isPending: false }),
    useDeleteOffer: () => ({ mutateAsync: state.deleteOffer, isPending: false }),
    useSaveDeal: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useSaveBumpGroup: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useOfferInsights: () => ({ data: state.insights, isSuccess: true }),
    useDismissedSuggestions: () => ({ data: state.dismissed }),
    useDismissSuggestion: () => ({ mutateAsync: state.dismiss, isPending: false }),
    useOfferTiers: () => ({ data: state.tiers, isPending: false }),
    useSaveLadder: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

import { OffersPage } from "./offers-page";

const envoy = { id: "envoy", name: "Envoy", price: 24000, cost: 12397, status: "active", is_archived: false, is_supply: false, is_visible: true, image_url: null };
const fusion = { id: "fusion", name: "Fusion", price: 30000, cost: 15000, status: "active", is_archived: false, is_supply: false, is_visible: true, image_url: null };

const deal = {
    id: "d1",
    name: "Envoy after Fusion",
    offer_product_id: "envoy",
    trigger_product_ids: ["fusion"],
    trigger_category_ids: ["c1"],
    offer_price: 19000,
    window_minutes: 10,
    is_active: true,
    look: "story",
    copy: null,
    last_chance_product_id: "envoy",
    last_chance_price: 19000,
    loss_confirmed_at: null,
    display_order: 0,
    starts_at: null,
    ends_at: null,
};

const bumpRow = (id: string, productId: string, over: Record<string, unknown> = {}) => ({
    id,
    product_id: productId,
    bump_product_id: "envoy",
    discount_percentage: 0,
    fixed_price: 10000,
    is_active: true,
    headline: null,
    description: null,
    display_order: 0,
    loss_confirmed_at: null,
    starts_at: null,
    ends_at: null,
    ...over,
});

afterEach(() => {
    cleanup();
    state.can = true;
    state.plan = "growth";
    state.playApp = false;
    state.deals = [];
    state.bumps = [];
    state.settings = { offers_paused: false, confirm_helper_enabled: false };
    state.saveSettings.mockClear();
    state.setActive.mockClear();
    state.deleteOffer.mockClear();
    state.insights = { later: [], together: [], quantity: [] };
    state.dismissed = new Set();
    state.dismiss.mockClear();
    state.tiers = [];
    state.builderOffers = [];
    state.builderOrders = new Map();
});

describe("OffersPage", () => {
    it("puts each offer under the step where the shopper sees it, with its numbers", () => {
        state.products = [envoy, fusion];
        state.deals = [deal];
        state.bumps = [bumpRow("b1", "fusion")];
        state.stats = {
            events: [
                { source: "deal", offer_id: "d1", placement: "after_order", shown: 40, taken: 6, declined: 34 },
                { source: "deal", offer_id: "d1", placement: "last_chance", shown: 34, taken: 3, declined: 31 },
            ],
            lines: [
                {
                    source: "deal",
                    offer_id: "d1",
                    placement: "after_order",
                    orders: 6,
                    delivered_orders: 4,
                    returned_orders: 0,
                    delivered_qty: 4,
                    returned_qty: 0,
                    delivered_revenue: 76000,
                    delivered_cost: 49588,
                    cost_missing: false,
                },
            ],
            baseline: { closed: 100, returned: 10 },
            can_see_cost: true,
        };
        const { getByTestId } = render(<OffersPage />);
        const after = getByTestId("offers-lane-after");
        const card = getByTestId("offer-deal-d1");
        expect(after.contains(card)).toBe(true);
        expect(card.textContent).toContain("offers.card.addFor Envoy");
        expect(card.textContent).toContain("offers.card.when offers.card.category Care, Fusion");
        expect(card.textContent).toContain("offers.card.lastChance Envoy");
        expect(card.textContent).toContain("offers.card.look.story");
        expect(getByTestId("offer-deal-d1-profit").textContent).toContain("26");
        // The add-on (10,000) sells below Envoy's cost: marked.
        const bump = getByTestId("offer-bump-b1");
        expect(getByTestId("offers-lane-form").contains(bump)).toBe(true);
        expect(getByTestId("offer-bump-b1-losing").textContent).toBe("offers.card.losing");
        expect(getByTestId("offers-strip-orders").textContent).toContain("6");
        expect(getByTestId("offers-strip-take").textContent).toContain("12");
    });

    it("shows a below-cost mark the member cannot work out from cost", () => {
        state.products = [{ ...envoy, cost: null }];
        state.deals = [{ ...deal, loss_confirmed_at: "2026-12-06T20:00:00Z" }];
        const { getByTestId } = render(<OffersPage />);
        expect(getByTestId("offer-deal-d1-losing")).toBeTruthy();
    });

    it("groups the add-on rows that offer the same thing at the same price", () => {
        state.products = [envoy, fusion, { ...fusion, id: "p3", name: "Wayfer" }];
        state.bumps = [bumpRow("b1", "fusion", { fixed_price: 20000 }), bumpRow("b2", "p3", { fixed_price: 20000 })];
        const { getAllByTestId } = render(<OffersPage />);
        const cards = getAllByTestId(/^offer-bump-[^-]+$/);
        expect(cards).toHaveLength(1);
        expect(cards[0].textContent).toContain("Fusion, Wayfer");
    });

    it("asks before switching on an offer that loses money, then sends the confirmation", async () => {
        state.products = [envoy, fusion];
        state.bumps = [bumpRow("b1", "fusion", { is_active: false })];
        const { getByTestId } = render(<OffersPage />);
        fireEvent.click(getByTestId("offer-bump-b1-switch"));
        expect(state.setActive).not.toHaveBeenCalled();
        expect(getByTestId("offers-loss-dialog").textContent).toContain("offers.loss.body");
        fireEvent.click(getByTestId("offers-loss-confirm"));
        await waitFor(() => expect(state.setActive).toHaveBeenCalledWith({ source: "bump", ids: ["b1"], active: true, confirmLoss: true }));
    });

    it("pauses every offer from the top switch", () => {
        const { getByTestId } = render(<OffersPage />);
        fireEvent.click(getByTestId("offers-pause-switch"));
        expect(state.saveSettings).toHaveBeenCalledWith({ offers_paused: true });
    });

    it("turns the confirm helper on, off by default", () => {
        const { getByTestId } = render(<OffersPage />);
        expect(getByTestId("offers-helper-switch").getAttribute("aria-checked")).toBe("false");
        fireEvent.click(getByTestId("offers-helper-switch"));
        expect(state.saveSettings).toHaveBeenCalledWith({ confirm_helper_enabled: true });
    });

    it("shows the 9,000 plan what it would get, with the way up", () => {
        state.plan = "starter";
        const { getByTestId, queryByTestId } = render(<OffersPage />);
        expect(getByTestId("offers-locked").textContent).toContain("offers.lock.title");
        expect(getByTestId("offers-upgrade").getAttribute("href")).toBe("/settings?section=billing&focus=plans");
        expect(queryByTestId("offers-new")).toBeNull();
        expect(queryByTestId("offers-pause")).toBeNull();
    });

    it("sells nothing inside the Play app", () => {
        state.plan = "starter";
        state.playApp = true;
        const { queryByTestId } = render(<OffersPage />);
        expect(queryByTestId("offers-locked")).toBeTruthy();
        expect(queryByTestId("offers-upgrade")).toBeNull();
    });

    it("lets members who cannot edit products read, not change", () => {
        state.can = false;
        state.products = [envoy, fusion];
        state.deals = [deal];
        const { getByTestId, queryByTestId } = render(<OffersPage />);
        expect(queryByTestId("offers-new")).toBeNull();
        expect(queryByTestId("offer-deal-d1-edit")).toBeNull();
        expect((getByTestId("offer-deal-d1-switch") as HTMLButtonElement).disabled).toBe(true);
        expect((getByTestId("offers-pause-switch") as HTMLButtonElement).disabled).toBe(true);
    });

    it("dates: says when an offer starts and when it ended", () => {
        state.products = [envoy, fusion];
        const day = 86_400_000;
        state.deals = [{ ...deal, starts_at: new Date(Date.now() + 3 * day).toISOString() }];
        state.bumps = [bumpRow("b1", "fusion", { ends_at: new Date(Date.now() - day).toISOString() })];
        const { getByTestId } = render(<OffersPage />);
        expect(getByTestId("offer-deal-d1").textContent).toContain("offers.card.soon");
        expect(getByTestId("offer-bump-b1").textContent).toContain("offers.card.ended");
    });

    it("Fermi noticed: an idea from the shop's orders opens the editor filled in, or hides for 30 days", async () => {
        state.products = [envoy, fusion];
        state.insights = { later: [{ from_id: "fusion", to_id: "envoy", count: 4 }], together: [], quantity: [] };
        const { getByTestId } = render(<OffersPage />);
        const idea = getByTestId("offers-idea-after");
        expect(idea.textContent).toContain("offers.ideas.after 4 Fusion Envoy");
        // 9% off 24,000 = 22,000 (rounded to 1,000), above the 12,397 cost.
        expect(idea.textContent).toMatch(/offers\.ideas\.pitch\.after Fusion Envoy \S*22,000/);
        expect(getByTestId("offers-idea-earns").textContent).toContain("9,603");
        fireEvent.click(getByTestId("offers-idea-dismiss"));
        await waitFor(() => expect(state.dismiss).toHaveBeenCalledWith("after:fusion:envoy"));
        fireEvent.click(getByTestId("offers-idea-make"));
        expect((getByTestId("offers-price") as HTMLInputElement).value).toBe("22000");
        expect(getByTestId("offers-offered").textContent).toContain("Envoy");
    });

    it("Fermi noticed: no idea for a product that already opens an offer", () => {
        state.products = [envoy, fusion];
        state.deals = [deal];
        state.insights = { later: [{ from_id: "fusion", to_id: "envoy", count: 4 }], together: [], quantity: [] };
        const { queryByTestId } = render(<OffersPage />);
        expect(queryByTestId("offers-ideas")).toBeNull();
    });

    it("quantity offers: a lane for the product page, each ladder with its price per piece", () => {
        state.products = [envoy, fusion];
        state.tiers = [
            { product_id: "envoy", min_quantity: 1, max_quantity: 1, price: 24000 },
            { product_id: "envoy", min_quantity: 2, max_quantity: 2, price: 22500 },
            { product_id: "envoy", min_quantity: 3, max_quantity: null, price: 21000 },
        ];
        state.insights = { later: [], together: [], quantity: [{ product_id: "envoy", orders: 20, multi: 3 }] };
        const { getByTestId } = render(<OffersPage />);
        const card = getByTestId("offer-qty-envoy");
        expect(getByTestId("offers-lane-qty").contains(card)).toBe(true);
        expect(card.textContent).toMatch(/offers\.qty\.rung 2 \S*45,000/);
        expect(card.textContent).toMatch(/offers\.qty\.rung 3 \S*63,000/);
        expect(card.textContent).toContain("offers.qty.took 3 20");
        fireEvent.click(getByTestId("offer-qty-envoy-edit"));
        expect((getByTestId("offers-qty-total-0") as HTMLInputElement).value).toBe("45000");
    });

    it("one door to a new offer: each kind opens its own screen", () => {
        state.products = [envoy, fusion];
        const { getByTestId, queryByTestId } = render(<OffersPage />);
        expect(queryByTestId("offers-builder-link")).toBeNull();
        const pick = (kind: string) => {
            fireEvent.click(getByTestId("offers-new"));
            fireEvent.click(getByTestId(`offers-recipe-${kind}`));
        };
        pick("form");
        expect(queryByTestId("offers-recipes")).toBeNull();
        expect(getByTestId("offers-type-form").getAttribute("aria-checked")).toBe("true");
        expect((getByTestId("offers-percent") as HTMLInputElement).value).toBe("10");
        fireEvent.keyDown(getByTestId("offers-editor"), { key: "Escape" });
        pick("after_last");
        expect(getByTestId("offers-last-price")).toBeTruthy();
        fireEvent.keyDown(getByTestId("offers-editor"), { key: "Escape" });
        pick("free_delivery");
        expect(state.push).toHaveBeenLastCalledWith("/offers/builder?new=free_delivery");
        cleanup();
        const again = render(<OffersPage />);
        fireEvent.click(again.getByTestId("offers-new"));
        fireEvent.click(again.getByTestId("offers-recipe-discount"));
        expect(state.push).toHaveBeenLastCalledWith("/offers/builder?new=discount");
    });

    it("«2 pieces for less» opens the quantity editor", () => {
        state.products = [envoy, fusion];
        const { getByTestId, queryByTestId } = render(<OffersPage />);
        fireEvent.click(getByTestId("offers-new"));
        expect(getByTestId("offers-recipes")).toBeTruthy();
        fireEvent.click(getByTestId("offers-recipe-qty"));
        expect(queryByTestId("offers-editor")).toBeNull();
        expect(getByTestId("offers-qty-editor")).toBeTruthy();
    });

    it("quantity offers: read-only members see the numbers too, and nothing while they are unknown", () => {
        state.can = false;
        state.products = [envoy];
        state.tiers = [{ product_id: "envoy", min_quantity: 2, max_quantity: null, price: 22500 }];
        state.insights = { later: [{ from_id: "fusion", to_id: "envoy", count: 4 }], together: [], quantity: [] };
        const { getByTestId, queryByTestId } = render(<OffersPage />);
        expect(getByTestId("offer-qty-envoy-took").textContent).toContain("offers.qty.tookNone");
        expect(queryByTestId("offer-qty-envoy-edit")).toBeNull();
        // Ideas are for members who can make offers.
        expect(queryByTestId("offers-ideas")).toBeNull();
    });

    it("builder offers sit in their step: a plain price on the product page, free delivery in the cart, with their orders", () => {
        state.products = [envoy, fusion];
        const row = (id: string, over: Record<string, unknown>) => ({
            id,
            name: null,
            scope_kind: "products",
            group_id: null,
            product_ids: ["envoy"],
            min_subtotal_iqd: null,
            min_pieces: null,
            governorates: null,
            reward_kind: "percent",
            reward_value: 10,
            is_active: true,
            combines: false,
            starts_at: null,
            ends_at: null,
            loss_confirmed_at: null,
            created_at: "2026-12-16T00:00:00Z",
            ...over,
        });
        state.builderOffers = [row("p1", {}), row("c1", { scope_kind: "store", product_ids: null, reward_kind: "free_delivery", reward_value: null, min_subtotal_iqd: 50000 })];
        state.builderOrders = new Map([["c1", 7]]);
        const { getByTestId } = render(<OffersPage />);
        const page = getByTestId("offer-builder-p1");
        const cart = getByTestId("offer-builder-c1");
        expect(getByTestId("offers-lane-qty").contains(page)).toBe(true);
        expect(getByTestId("offers-lane-form").contains(cart)).toBe(true);
        expect(page.getAttribute("href")).toBe("/offers/builder?offer=p1");
        expect(page.textContent).toContain("10%");
        expect(cart.textContent).toContain("offers.bo.free");
        expect(getByTestId("offer-builder-c1-orders").textContent).toBe("offers.bo.orders 7");
        expect(getByTestId("offer-builder-p1-orders").textContent).toBe("offers.bo.orders 0");
    });
});
