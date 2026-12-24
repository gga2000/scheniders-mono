// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * The Activity log by person, shop or day (board idea 14): each filter goes
 * to the address and to the server, and a filtered view opens from its link.
 */

const address = vi.hoisted(() => ({ search: "", replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(address.search),
  useRouter: () => ({ replace: address.replace }),
}));

const NOOR = "00000000-0000-4000-8000-000000000003";
const SHOP = "10000000-0000-4000-8000-000000000007";
const LOG = {
  id: "log-1",
  action: "plan_change",
  details: { plan: "growth", previous_plan: "starter", reason: "asked" },
  tenant_id: SHOP,
  actor: "Noor",
  created_at: "2026-11-22T16:00:00Z",
  business_name: "Kut Perfumes",
};

const server = vi.hoisted(() => ({ logs: [] as unknown[], fail: false, asked: [] as string[] }));
vi.mock("@/lib/admin-fetch", () => ({
  adminFetch: async (url: string) => {
    server.asked.push(url);
    if (url.startsWith("/api/admin-users")) {
      return Response.json({
        users: [
          { id: NOOR, display_name: "Noor", email: "n@x.co", role: "support_staff", active: true },
          { id: "00000000-0000-4000-8000-000000000009", display_name: "Hussein", email: "h@x.co", role: "support_staff", active: false },
        ],
      });
    }
    if (url.startsWith("/api/find")) {
      const shop = { id: SHOP, name: "Kut Perfumes", number: 100187, slug: null, city: null, status: "active", is_demo: false, phone: null };
      return Response.json({ query: new URL(url, "http://x").searchParams.get("q"), phone_search: false, shops: [shop], orders: [], orders_more: false, customers: [] });
    }
    if (server.fail) return Response.json({ error: "x" }, { status: 500 });
    const shop = url.includes("tenant_id") ? { shop: { id: SHOP, business_name: "Kut Perfumes", display_id: 100187 } } : {};
    return Response.json({ logs: server.logs, total: server.logs.length, page: 1, limit: 50, ...shop });
  },
}));

const { ActivityLog } = await import("./activity-log");

function show(search = "") {
  address.search = search;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ActivityLog />
    </QueryClientProvider>,
  );
  return client;
}
const wentTo = () => new URLSearchParams(String(address.replace.mock.lastCall?.[0]));

beforeEach(() => {
  Object.assign(server, { logs: [LOG], fail: false, asked: [] });
  address.replace.mockClear();
  // 00:30 on Thursday 24 December in Baghdad: still the 23rd in UTC.
  vi.useFakeTimers({ now: Date.parse("2026-12-24T00:30:00+03:00"), toFake: ["Date"] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("the filters", () => {
  it("put a person in the address, back on page 1", async () => {
    show("page=3&kind=money");
    await screen.findByRole("option", { name: "Noor" });
    expect(screen.getByRole("option", { name: "Hussein (removed)" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Person"), { target: { value: NOOR } });
    expect(Object.fromEntries(wentTo())).toEqual({ person: NOOR, kind: "money" });
  });

  it("put today in the address as its Baghdad day", async () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Today" }));
    expect(Object.fromEntries(wentTo())).toEqual({ from: "2026-12-24", to: "2026-12-24" });
  });

  it("find a shop by name or number and put it in the address", async () => {
    show();
    fireEvent.change(screen.getByRole("combobox", { name: "Shop name or number" }), { target: { value: "100187" } });
    fireEvent.click(await screen.findByRole("button", { name: /Kut Perfumes/ }));
    expect(Object.fromEntries(wentTo())).toEqual({ shop: SHOP });
  });

  it("wait for a whole day typed by hand, and never make an empty range", () => {
    show();
    fireEvent.click(screen.getByRole("button", { name: "Pick days" }));
    fireEvent.change(screen.getByLabelText("First day"), { target: { value: "0002-12-20" } });
    expect(address.replace).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("First day"), { target: { value: "2026-12-20" } });
    expect(Object.fromEntries(wentTo())).toEqual({ from: "2026-12-20" });
    fireEvent.change(screen.getByLabelText("Last day"), { target: { value: "2026-12-10" } });
    expect(Object.fromEntries(wentTo())).toEqual({ from: "2026-12-10", to: "2026-12-10" });
  });

  it("open from a link: the server filters, and the shop is named", async () => {
    show(`person=${NOOR}&shop=${SHOP}&from=2026-12-23&to=2026-12-23`);
    expect(await screen.findByRole("button", { name: "Show every shop" })).toBeTruthy();
    expect(await screen.findByText("#100187")).toBeTruthy();
    expect(server.asked).toContain(`/api/activity?page=1&limit=50&staff_id=${NOOR}&tenant_id=${SHOP}&date_from=2026-12-23&date_to=2026-12-23`);
    expect(screen.getByRole("button", { name: "Yesterday" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("name themselves over no result, and clear in one press", async () => {
    server.logs = [];
    show(`person=${NOOR}&shop=${SHOP}&kind=money&from=2026-12-24&to=2026-12-24`);
    const title = await screen.findByText("No steps match these filters");
    await waitFor(() => {
      const said = title.closest("section")?.textContent;
      for (const word of ["Noor", "Kut Perfumes", "Money", "Today"]) expect(said).toContain(word);
    });
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(address.replace.mock.lastCall?.[0]).toBe("?");
  });

  it("say the log is empty, not filtered, when nothing is on", async () => {
    server.logs = [];
    show();
    expect(await screen.findByText("No steps yet")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();
  });
});

describe("a step", () => {
  it("shows what it was before and after, and its reason once", async () => {
    show();
    const row = (await screen.findByText("Moved to the Team plan")).closest("tr");
    expect(row?.textContent).toMatch(/Start\s*to\s*Team/);
    expect(row?.textContent).toContain("Reason: asked");
    expect(row?.textContent).not.toContain("Previous plan");
    expect(screen.getByText("1 step, newest first")).toBeTruthy();
  });
});

/*
 * Round 23 (UX new 2): the log reads again when staff come back to the tab,
 * and a failed read kept the last rows with nothing to say they may be old.
 */
describe("after a failed read", () => {
  it("keeps the rows and says how old the list is", async () => {
    const client = show();
    await screen.findByText("Kut Perfumes");
    expect(screen.queryByText(/Could not refresh/)).toBeNull();
    server.fail = true;
    await client.refetchQueries({ queryKey: ["admin", "activity"] });
    expect(await screen.findByText(/Could not refresh the activity log\. This list is from 00:30\./)).toBeTruthy();
    expect(screen.getByText("Kut Perfumes")).toBeTruthy();
    expect(screen.getByText("1 step, newest first")).toBeTruthy();
  });

  it("says a first read failed, never an empty log", async () => {
    server.fail = true;
    show();
    expect(await screen.findByText(/Try again/)).toBeTruthy();
    expect(screen.queryByText("No steps yet")).toBeNull();
  });
});
