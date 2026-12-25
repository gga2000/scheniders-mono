// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

/*
 * The top search (package 4, idea 23): one box on every page for shops,
 * orders and phones. A server error or a lost connection says the search did
 * not load, never "Nothing found", so staff never take a shop or an order that
 * exists for one that does not. Results come in three groups; an order opens
 * a read-only card with its shop; a short phone asks for six digits.
 */

vi.mock("@/lib/admin-fetch", () => ({ adminFetch: (input: string, init?: RequestInit) => fetch(input, init) }));
const push = vi.fn();
vi.mock("next/navigation", () => ({ usePathname: () => "/support", useRouter: () => ({ push }) }));
let fullPhones = true;
vi.mock("@/hooks/use-admin-auth", () => ({ useCan: () => () => fullPhones }));
vi.mock("next-themes", () => ({ useTheme: () => ({ theme: "light", setTheme: vi.fn() }) }));
vi.mock("@/components/layout/bell/notification-bell", () => ({ NotificationBell: () => null }));

const { AdminTopbar } = await import("./admin-topbar");

const SHOP = "33333333-3333-4333-8333-333333333333";
const ORDER = "44444444-4444-4444-8444-444444444444";

const found = (query: string, over: Record<string, unknown> = {}) => ({
  query,
  phone_search: false,
  shops: [],
  orders: [],
  orders_more: false,
  customers: [],
  ...over,
});
const order = {
  id: ORDER,
  order_id: "4261207005",
  tenant_id: SHOP,
  shop_name: "Rafidain Perfumes",
  shop_number: 100184,
  is_demo: false,
  customer_name: "Ahmed Kadhim",
  phone: "0770 ••• 4567",
  secondary_phone: null,
  city: "Baghdad",
  address: null,
  status: "in_transit",
  price: 29750,
  delivery_fee: 5000,
  is_return: false,
  is_replacement: false,
  is_test: false,
  courier: "Prime",
  items: [{ name: "Envoy", variant: null, quantity: 2 }],
  created_at: "2026-12-15T10:00:00Z",
  delivered_at: null,
  cancelled_at: null,
  number_hit: true,
};
const answer = (status: number, body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status }));

let fetchMock: ReturnType<typeof vi.fn>;
function wrap(children: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
beforeEach(() => {
  fetchMock = vi.fn();
  push.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const box = () => screen.getByPlaceholderText("Find a shop, order number or phone");
const search = (text: string) => fireEvent.change(box(), { target: { value: text } });

describe("AdminTopbar find anything", () => {
  it("shows on pages other than Merchants", () => {
    render(wrap(<AdminTopbar user={null} />));
    expect(box()).toBeTruthy();
  });

  it("says the search did not load when the server answers an error, never 'Nothing found'", async () => {
    fetchMock.mockImplementation(() => answer(500, { error: "Search failed" }));
    render(wrap(<AdminTopbar user={null} />));

    search("Kawkab");

    expect((await screen.findByRole("alert")).textContent).toBe("Could not load the search results.Try again");
    expect(screen.queryByText(/Nothing found/)).toBeNull();
  });

  it("still looks up 4 or 5 digits (order and shop numbers), and asks for 6 for a phone when nothing matches", async () => {
    fetchMock.mockImplementation(() => answer(200, found("0770", {})));
    render(wrap(<AdminTopbar user={null} />));
    search("0770");
    expect(await screen.findByText(/Type 6 digits or more to find a phone\./)).toBeTruthy();
    // Support staff find a customer by the whole number only: part of one would give away the hidden digits.
    cleanup();
    fullPhones = false;
    render(wrap(<AdminTopbar user={null} />));
    search("0770");
    expect(await screen.findByText(/Type the whole phone number to find a customer\./)).toBeTruthy();
    fullPhones = true;
    expect(fetchMock).toHaveBeenCalledWith("/api/find?q=0770", expect.anything());
  });

  it("groups the answer and opens an order as a read-only card with its shop", async () => {
    fetchMock.mockImplementation((url: string) => {
      expect(url).toBe("/api/find?q=4261207005");
      return answer(200, found("4261207005", { orders: [order] }));
    });
    render(wrap(<AdminTopbar user={null} />));
    search("4261207005");

    fireEvent.click(await screen.findByRole("button", { name: /4261207005/ }));
    const card = screen.getByRole("article", { name: "Order 4261207005" });
    expect(card.textContent).toContain("Rafidain Perfumes");
    expect(card.textContent).toContain("Envoy ×2");
    expect(card.textContent).toContain("0770 ••• 4567");
    expect(card.textContent).toContain("Read only");

    fireEvent.click(screen.getByRole("button", { name: /Open shop/ }));
    expect(push).toHaveBeenCalledWith(`/merchants/${SHOP}`);
  });

  it("says nothing was found when the answer is empty", async () => {
    fetchMock.mockImplementation(() => answer(200, found("zzzz")));
    render(wrap(<AdminTopbar user={null} />));
    search("zzzz");
    // The typed words sit in their own <bdi>, so the line is read as a whole.
    expect((await screen.findByText(/Nothing found for/)).textContent).toMatch(/Nothing found for “zzzz”/);
  });
});
