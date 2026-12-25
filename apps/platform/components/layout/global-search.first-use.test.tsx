import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Order } from "@/types/order";

/**
 * What the search needs downloads apart from the page. These follow someone
 * faster than that download, or without a connection for it. Once it is here it
 * stays, so they run in this order: never asked for, refused, late.
 */

const H = vi.hoisted(() => ({ download: vi.fn<() => Promise<void>>(), search: vi.fn(), push: vi.fn() }));

// The connection every such download goes over.
vi.mock("./lazy-part", async (importOriginal) => {
    const real = await importOriginal<typeof import("./lazy-part")>();
    const overIt = new Map<unknown, () => Promise<unknown>>();
    const over = <T,>(load: () => Promise<T>) => {
        if (!overIt.has(load)) overIt.set(load, () => H.download().then(load));
        return overIt.get(load) as () => Promise<T>;
    };
    return {
        ...real,
        warmPart: <T,>(load: () => Promise<T>) => real.warmPart(over(load)),
        useLazyPart: <T,>(load: () => Promise<T>, when: boolean, onFail: (error: unknown) => void) => real.useLazyPart(over(load), when, onFail),
    };
});
vi.mock("@/lib/repositories/order-repository", () => ({ orderRepository: { search: H.search, findById: vi.fn() } }));
vi.mock("@/lib/repositories/product-repository", () => ({ productRepository: { searchByName: async () => [] } }));
vi.mock("@/lib/report-error", () => ({ reportError: vi.fn() }));
vi.mock("@/components/auth/auth-provider", () => ({
    useAuth: () => ({ session: { access_token: "t" }, clientReady: true, tenantId: "tenant-1", user: { id: "user-1" }, role: "admin", permissions: [] }),
}));
vi.mock("@/components/providers/language-provider", () => ({ useLanguage: () => ({ t: (key: string) => key, language: "en" }) }));
vi.mock("@/hooks/use-status-label", () => ({ useStatusLabel: () => (status: string) => status }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: H.push }), usePathname: () => "/dashboard" }));
vi.mock("@/hooks/use-prime-link", () => ({ usePrimeConnection: () => ({ connected: false }) }));
vi.mock("@/hooks/use-bookings", () => ({ useIsBookingStore: () => false }));
// The rest of the top bar.
vi.mock("@/components/chat/chat-trigger", () => ({ ChatTrigger: () => null }));
vi.mock("@/components/support/support-trigger", () => ({ SupportTrigger: () => null }));
vi.mock("@/components/support/change-request-button", () => ({ ChangeRequestButton: () => null }));
vi.mock("@/components/helper/helper-trigger", () => ({ HelperTrigger: () => null }));
vi.mock("@/components/goals/goal-mini-host", () => ({ GoalMiniHost: () => null }));
vi.mock("@/components/billing/trial-chip", () => ({ TrialChip: () => null }));
vi.mock("./demo-store-chip", () => ({ DemoStoreChip: () => null }));
vi.mock("./notifications-dropdown", () => ({ NotificationsDropdown: () => null }));
vi.mock("./merchant-code-badge", () => ({ MerchantCodeBadge: () => null }));
vi.mock("./theme-toggle", () => ({ ThemeToggle: () => null }));
vi.mock("./language-toggle", () => ({ LanguageToggle: () => null }));
vi.mock("./nav-accent-picker", () => ({ NavAccentPicker: () => null }));

import { GlobalSearch, TopBar } from "./global-search";

const show = (page: React.ReactNode) =>
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{page}</QueryClientProvider>);
const box = () => screen.getByRole("combobox");
const type = (text: string) => {
    fireEvent.focus(box());
    fireEvent.change(box(), { target: { value: text } });
};

afterEach(() => {
    cleanup();
    vi.useRealTimers();
});
beforeEach(() => {
    H.download.mockReset();
    H.push.mockReset();
    window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} })) as unknown as typeof window.matchMedia;
    Element.prototype.scrollIntoView = vi.fn();
    H.search.mockResolvedValue([{ id: "9", order_id: "LF-9", phone: "07709998888", customer_name: "Sara", price: 25000, status: "delivered", created_at: "2026-10-01T10:00:00Z", items: [] } as unknown as Order]);
});

describe("GlobalSearch, the first time it is used", () => {
    it("downloads once the page is quiet, not with it; a phone has no search and never does", async () => {
        vi.useFakeTimers();
        H.download.mockReturnValue(new Promise(() => {}));
        const { unmount } = show(<TopBar isMobile />);
        await act(() => vi.advanceTimersByTimeAsync(60_000));
        expect(screen.queryByRole("combobox")).toBeNull();
        expect(H.download).not.toHaveBeenCalled();
        unmount();

        show(<TopBar />);
        expect(box()).toBeTruthy();
        expect(H.download).not.toHaveBeenCalled();
        await act(() => vi.advanceTimersByTimeAsync(60_000));
        expect(H.download).toHaveBeenCalledTimes(1);
    });

    it("says it could not be downloaded, instead of waiting for good or claiming nothing was found", async () => {
        H.download.mockRejectedValue(new Error("Failed to load chunk"));
        const { container } = show(<GlobalSearch />);
        type("LF-9");
        await screen.findByText("orders.ui.searchFailedOffline", undefined, { timeout: 2000 });
        await waitFor(() => expect(container.querySelector("[aria-busy]")).toBeNull());
        expect(screen.queryByText("search.noResults")).toBeNull();
    });

    it("keeps what was typed, and the Enter pressed on it, until it arrives", async () => {
        let arrive = () => {};
        H.download.mockReturnValue(new Promise<void>((resolve) => { arrive = resolve; }));
        const { container } = show(<GlobalSearch />);
        type("LF-9");
        fireEvent.keyDown(box(), { key: "Enter" });
        // The orders have answered by now; what lists them has not come.
        await waitFor(() => expect(H.search).toHaveBeenCalled(), { timeout: 2000 });
        expect(container.querySelector("[aria-busy]")).toBeTruthy();
        expect(H.push).not.toHaveBeenCalled();

        await act(async () => arrive());
        await waitFor(() => expect(H.push).toHaveBeenCalledWith("/orders?search=LF-9"), { timeout: 5000 });
        expect(H.push).toHaveBeenCalledTimes(1);
    });
});
