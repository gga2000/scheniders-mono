/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useDailyVisit } from "@/components/merchant-guide/daily/daily-store";
import { useGuideSetup } from "@/components/merchant-guide/guide-setup-store";
import type { TenantRow } from "@/lib/frame-reads";
import { FirstDaysHome } from "./first-days-home";

const db = vi.hoisted(() => ({ practice: 0, product: null as { name: string; price: number; image_url: string } | null, end: vi.fn(async () => undefined) }));
const support = vi.hoisted(() => ({ whatsapp: null as string | null, open: vi.fn() }));
const drawStory = vi.hoisted(() => vi.fn());

vi.mock("@/lib/supabase", () => ({
    supabase: {
        from: (table: string) => {
            const answer = table === "orders" ? { count: db.practice, error: null } : { data: db.product, error: null };
            const chain: Record<string, unknown> = { then: (done: (v: unknown) => unknown) => Promise.resolve(answer).then(done), maybeSingle: async () => answer };
            for (const step of ["select", "eq", "gt", "not", "neq", "is", "order", "limit"]) chain[step] = () => chain;
            return chain;
        },
    },
}));
vi.mock("@/components/merchant-guide/use-merchant-guide-data", () => ({ usePracticeOrderActions: () => ({ end: db.end, ending: false }) }));
vi.mock("@/hooks/use-storefront-url", () => ({ useStorefrontUrlState: (slug: string) => ({ url: `https://${slug}.usefermi.com`, resolved: true }) }));
vi.mock("@/components/shared/live-shop-phone", () => ({ LiveShopPhone: ({ url }: { url: string | null }) => <div data-testid="shop">{url}</div> }));
vi.mock("@/hooks/use-support", () => ({ useSupportThread: () => ({ data: { whatsapp: support.whatsapp } }) }));
vi.mock("@/store/use-support-store", () => ({ useSupportStore: (pick: (s: { open: () => void }) => unknown) => pick({ open: support.open }) }));
vi.mock("@/components/goals/goal-slot", () => ({ GoalSlot: ({ ask }: { ask: boolean }) => <div data-testid="goal">{ask ? "asks" : "waits"}</div> }));
vi.mock("@/components/dashboard/widgets/recent-orders-feed", () => ({ RecentOrdersFeed: () => <div data-testid="feed" /> }));
vi.mock("@/lib/draw-story", () => ({ drawStory, loadStoryPhoto: async () => null }));

const NOW = Date.parse("2026-12-24T09:00:00Z");
const DAY = 86_400_000;
const shop = (day: number) => ({ id: "t", slug: "noon", business_name: "Noon", status: "trial", is_demo: false, created_at: new Date(NOW - (day - 1) * DAY).toISOString() }) as TenantRow;

function show({ day = 1, orders = 0 } = {}) {
    render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            <FirstDaysHome tenant={shop(day)} orders={orders} recentOrders={[]} updatedAt={NOW} now={NOW} onOrder={() => undefined} />
        </QueryClientProvider>,
    );
}

beforeEach(() => {
    db.practice = 0;
    db.product = null;
    db.end.mockClear();
    support.whatsapp = null;
    support.open.mockClear();
    drawStory.mockClear();
    useDailyVisit.setState({ view: null, opened: false, onHome: false });
    useGuideSetup.setState({ step: null, resume: null });
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("prefers-reduced-motion"), media: query, addListener: () => undefined, removeListener: () => undefined, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList);
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

describe("Home in a shop's first days", () => {
    it("shows the merchant's own shop with its link", async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
        show();
        expect(screen.getByTestId("shop").textContent).toBe("https://noon.usefermi.com");
        fireEvent.click(screen.getByTestId("first-days-copy-link"));
        await waitFor(() => expect(writeText).toHaveBeenCalledWith("https://noon.usefermi.com"));
        expect(screen.queryByTestId("feed")).toBeNull();
        expect(screen.queryByTestId("first-days-first-customer")).toBeNull();
        expect(screen.queryByTestId("first-days-practice")).toBeNull();
    });

    it("opens the day's own card from the page, and keeps it from coming up by itself meanwhile", () => {
        useDailyVisit.setState({ view: { next: "phone" } as never });
        show();
        expect(useDailyVisit.getState().onHome).toBe(true);
        fireEvent.click(screen.getByTestId("first-days-step-go"));
        expect(useDailyVisit.getState().opened).toBe(true);
        cleanup();
        expect(useDailyVisit.getState().onHome).toBe(false);
    });

    it("goes back to the shop's set-up while it is not finished", () => {
        const resume = vi.fn();
        useGuideSetup.setState({ step: "product" as never, resume });
        show();
        fireEvent.click(screen.getByTestId("first-days-step-go"));
        expect(resume).toHaveBeenCalledTimes(1);
    });

    it("helps bring the first customer from the third day on, until one orders", async () => {
        db.product = { name: "Perfume", price: 25_000, image_url: "https://x/p.jpg" };
        show({ day: 3 });
        expect(screen.getByTestId("first-days-first-customer")).toBeTruthy();
        await waitFor(() => expect(drawStory).toHaveBeenCalled());
        expect(drawStory.mock.calls[0][1]).toMatchObject({ shop: "Noon", product: "Perfume", address: "noon.usefermi.com" });
        fireEvent.click(screen.getByTestId("first-days-team"));
        expect(support.open).toHaveBeenCalledTimes(1);
        cleanup();

        support.whatsapp = "https://wa.me/1";
        show({ day: 3 });
        expect(screen.getByTestId("first-days-team").getAttribute("href")).toBe("https://wa.me/1");
        cleanup();

        show({ day: 3, orders: 1 });
        expect(screen.queryByTestId("first-days-first-customer")).toBeNull();
        expect(screen.getByTestId("feed")).toBeTruthy();
    });

    it("asks for a daily goal only once a first order has come", () => {
        show();
        expect(screen.getByTestId("goal").textContent).toBe("waits");
        cleanup();
        show({ orders: 1 });
        expect(screen.getByTestId("goal").textContent).toBe("asks");
    });

    it("keeps the guide's practice orders apart, and clears them", async () => {
        db.practice = 3;
        show();
        expect((await screen.findByTestId("first-days-practice")).textContent).toContain("(3)");
        fireEvent.click(screen.getByTestId("first-days-practice-clear"));
        expect(db.end).toHaveBeenCalledTimes(1);
    });
});
