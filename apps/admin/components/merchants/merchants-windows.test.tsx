// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useAdminStore } from "@/store/use-admin-store";
import type { AdminTenant } from "@/types/admin";

/*
 * The views and windows of Merchants that open on a press download on that
 * press: the page was 631 KB before its first shop. These check that each
 * still opens, and that Escape reaches the window on top.
 */

const shop = (n: number) =>
  ({
    id: `00000000-0000-4000-8000-00000000000${n}`,
    display_id: 100_000 + n,
    business_name: `Shop ${n}`,
    slug: `shop-${n}`,
    plan: "starter",
    status: "active",
    trial_ends_at: null,
    branding: { logo_url: null, primary_color: "#1E1E1E", secondary_color: "#8b5cf6" },
    settings: { timezone: "Asia/Baghdad", language: "ar", currency: "IQD" },
    contact_email: null,
    contact_phone: null,
    address: null,
    city: "Baghdad",
    created_at: "2026-11-01T09:00:00Z",
    tags: [],
    last_active_at: null,
    fees_30d: 0,
    fees_today: 0,
    order_sparkline: [],
    staff_health_score: 80,
    staff_health_parts: { status: 40, wallet: 20, orders: 20 },
    wallet: { balance_iqd: 20_000, threshold_iqd: 5_000, total_charged_iqd: 0, total_topped_up_iqd: 20_000 },
  }) as AdminTenant;
const SHOPS = [shop(1), shop(2)];

vi.mock("@/hooks/use-infinite-merchants", () => ({
  useInfiniteMerchants: () => ({
    data: { pages: [{ merchants: SHOPS, total: 2, page: 1, limit: 50 }], pageParams: [1] },
    dataUpdatedAt: 1,
    merchants: SHOPS,
    pageIds: [SHOPS.map((s) => s.id)],
    total: 2,
    isLoading: false,
    isError: false,
    isRefetchError: false,
    isFetchNextPageError: false,
    error: null,
    isFetching: false,
    isFetchingNextPage: false,
    hasNextPage: false,
    refetch: () => {},
    fetchNextPage: () => {},
  }),
}));
vi.mock("@/hooks/use-last-actors", () => ({ useLastActors: () => ({ actors: {}, failed: false, error: null, retrying: false, retry: () => {} }) }));
vi.mock("@/hooks/use-admin-auth", () => ({ useAdminAuth: () => ({ role: "super_admin" }), useCan: () => () => true }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, replace: () => {} }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/merchants",
}));

const { MerchantsView } = await import("./merchants-view");

beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} unobserve() {} });
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} unobserve() {} });
  vi.stubGlobal("fetch", async () => new Response("{}", { status: 503 }));
  useAdminStore.setState({ viewMode: "cards", selectedMerchants: new Set(), toolbarCollapsed: false });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const open = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MerchantsView />
    </QueryClientProvider>,
  );

// First in the file: only here is the window's code still to come, so React shows it before it runs plain effects.
it("the shortcuts hear a key from the moment they show", async () => {
  open();
  const shown = new Promise<void>((resolve) => {
    new MutationObserver((_, watch) => {
      if (!screen.queryByRole("dialog")) return;
      watch.disconnect();
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      resolve();
    }).observe(document.body, { childList: true, subtree: true });
  });
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "?" }));
  await shown;
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("? opens the shortcuts, and Escape closes them without touching the picked shops", async () => {
  open();
  useAdminStore.setState({ selectedMerchants: new Set([SHOPS[0].id]) });
  fireEvent.keyDown(document, { key: "?" });
  expect(await screen.findByRole("dialog")).toBeTruthy();
  fireEvent.keyDown(document, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(useAdminStore.getState().selectedMerchants.size).toBe(1);
});

it("a second ? closes the shortcuts too", async () => {
  open();
  fireEvent.keyDown(document, { key: "?" });
  await screen.findByRole("dialog");
  fireEvent.keyDown(document, { key: "?" });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("the board shows its columns once it is here", async () => {
  open();
  useAdminStore.setState({ viewMode: "kanban" });
  expect(await screen.findByText("Shop 2")).toBeTruthy();
});

it("two picked shops can be put side by side", async () => {
  open();
  useAdminStore.setState({ selectedMerchants: new Set(SHOPS.map((s) => s.id)) });
  fireEvent.click(await screen.findByRole("button", { name: "قارن 2 متاجر" }));
  expect((await screen.findByRole("dialog")).textContent).toContain("Shop 1");
});
