// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const { nav } = vi.hoisted(() => ({
    nav: { params: new URLSearchParams(), push: vi.fn() },
}));

vi.mock("next/navigation", () => ({
    usePathname: () => "/orders",
    useRouter: () => ({ push: nav.push, replace: vi.fn() }),
    useSearchParams: () => nav.params,
}));
vi.mock("@/components/auth/auth-provider", () => ({
    useAuth: () => ({ user: { id: "u1" }, tenantId: "t1", role: "admin" }),
}));
vi.mock("@/hooks/use-tenant", () => ({
    useTenant: () => ({ data: { display_id: 100200 } }),
}));
vi.mock("./use-merchant-guide-data", () => ({
    useGuideProgress: () => ({
        data: { answers: { channel: "online" }, sound_on: true, foundation_done_at: null, done_seen_at: null, phases: {} },
        isSuccess: true,
        refetch: vi.fn(),
    }),
    useGuideShop: () => ({
        data: { status: { shop: true, product: false, open: false }, firstProduct: null },
        refetch: vi.fn(),
    }),
}));
vi.mock("./guide-intro", () => ({ GuideIntro: () => <div data-testid="film" /> }));
vi.mock("@/lib/supabase", () => ({
    supabase: {
        from: () => ({
            select: () => ({
                eq: () => ({
                    eq: () => ({
                        order: () =>
                            Promise.resolve({
                                data: [
                                    { event: "story_seen", created_at: "2026-12-16T05:00:00Z" },
                                    { event: "story_done", created_at: "2026-12-16T05:00:40Z" },
                                ],
                                error: null,
                            }),
                    }),
                }),
            }),
        }),
    },
}));

import { GuideDebugPanel } from "./guide-debug-panel";

function show() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
        <QueryClientProvider client={client}>
            <GuideDebugPanel />
        </QueryClientProvider>,
    );
}

beforeEach(() => {
    localStorage.clear();
    nav.params = new URLSearchParams();
    nav.push.mockClear();
});
afterEach(cleanup);

describe("guide checking panel (Ali, 16 Dec)", () => {
    it("stays hidden without the address flag, so merchants never see it", () => {
        show();
        expect(screen.queryByTestId("guide-debug-panel")).toBeNull();
    });

    it("opens with ?guide-debug=1, says where the guide stands and what the record holds", async () => {
        nav.params = new URLSearchParams("guide-debug=1");
        show();
        // Name and logo in, no look kept yet: the look card comes before the first product.
        expect(screen.getByTestId("guide-debug-stage").textContent).toBe("The look card right after the logo: three looks for the trade");
        expect(screen.getByText("#100200 · admin")).toBeTruthy();
        await waitFor(() => expect(screen.getByTestId("guide-debug-step-story_done").textContent).toContain("+40s"));
        expect(localStorage.getItem("fermiGuideDebug")).toBe("1");
    });

    it("stays open on this device after the flag leaves the address, until it is closed", () => {
        localStorage.setItem("fermiGuideDebug", "1");
        show();
        expect(screen.getByTestId("guide-debug-panel")).toBeTruthy();
        act(() => {
            fireEvent.click(screen.getByRole("button", { name: "Close" }));
        });
        expect(screen.queryByTestId("guide-debug-panel")).toBeNull();
        expect(localStorage.getItem("fermiGuideDebug")).toBeNull();
    });

    it("restarts the guide only on a second tap", () => {
        nav.params = new URLSearchParams("guide-debug=1");
        show();
        fireEvent.click(screen.getByTestId("guide-debug-restart"));
        expect(nav.push).not.toHaveBeenCalled();
        fireEvent.click(screen.getByTestId("guide-debug-restart"));
        expect(nav.push).toHaveBeenCalledWith("/orders?guide=start");
    });

    it("plays the film over the page on demand", () => {
        nav.params = new URLSearchParams("guide-debug=1");
        show();
        fireEvent.click(screen.getByRole("button", { name: "Play film" }));
        expect(screen.getByTestId("film")).toBeTruthy();
    });
});
