// @vitest-environment jsdom
import { createElement, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { TeamSavedView } from "@/lib/saved-views";

/*
 * The Merchants toolbar's bookmark: saved sets of filters kept in the
 * database. TEAM lists the views shared with everyone, each naming its maker;
 * ONLY ME the caller's own unshared ones. A pick puts every filter of the
 * view on the list (and takes off the ones it does not name), Save keeps the
 * list's filters under a name (shared only when "Share with team" is on),
 * delete shows only on views the caller may delete, and the bookmark turns
 * amber, naming the view, only while the list is still filtered as it says.
 * Views this browser kept before are uploaded once as the caller's own.
 */

const ME = "11111111-1111-4111-8111-111111111111";
const ALI = "22222222-2222-4222-8222-222222222222";
const NONE = { planFilter: null, statusFilter: null, cityFilter: null, balanceFilter: null, healthFilter: null };

function view(over: Partial<TeamSavedView> & Pick<TeamSavedView, "id" | "name">): TeamSavedView {
  return {
    created_by: ME,
    filters: NONE,
    shared: false,
    created_at: "2026-12-14T08:00:00Z",
    creator_name: "Noor",
    mine: true,
    can_delete: true,
    ...over,
  };
}

const TRIALS = view({
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  name: "Trials ending this week",
  filters: { ...NONE, statusFilter: "trial" },
  shared: true,
  created_by: ALI,
  creator_name: "Ali",
  mine: false,
  can_delete: false,
});
const BIG = view({
  id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  name: "My big shops",
  filters: { ...NONE, planFilter: "enterprise" },
});

let served: TeamSavedView[];
type Sent = { url: string; method: string; body: unknown };
const sent: Sent[] = [];
let nextPostAnswer: { status: number; body: unknown } | null = null;
let readStatus = 200;

vi.mock("@/lib/admin-fetch", () => ({
  adminFetch: vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    if (method === "GET") {
      const body = readStatus === 200 ? { views: served } : { error: "Failed to read the saved views" };
      return new Response(JSON.stringify(body), { status: readStatus });
    }
    const body: unknown = init?.body ? JSON.parse(String(init.body)) : undefined;
    sent.push({ url, method, body });
    if (method === "POST") {
      const answer = nextPostAnswer ?? {
        status: 201,
        body: { view: { ...BIG, id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", name: (body as { name: string }).name } },
      };
      return new Response(JSON.stringify(answer.body), { status: answer.status });
    }
    return new Response(JSON.stringify({ success: true }), { status: 200 });
  }),
  timedOut: () => false,
}));

const { useAdminStore } = await import("@/store/use-admin-store");
const { SavedViewsMenu, viewMatchesFilters } = await import("./saved-views-menu");

const store = () => useAdminStore.getState();

beforeEach(() => {
  served = [TRIALS, BIG];
  sent.length = 0;
  nextPostAnswer = null;
  readStatus = 200;
  useAdminStore.setState({ savedViews: [], activeViewId: null });
  store().clearFilters();
});
afterEach(cleanup);

function renderMenu() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children);
  return render(<SavedViewsMenu />, { wrapper });
}

async function openMenu() {
  renderMenu();
  fireEvent.click(screen.getByRole("button", { name: /^Saved views/ }));
  await screen.findByRole("button", { name: /^Trials ending this week/ });
}

describe("the saved views menu", () => {
  it("lists team views with their maker under TEAM and mine under ONLY ME", async () => {
    await openMenu();
    const team = screen.getByRole("list", { name: "Team views" });
    expect(team.textContent).toContain("Trials ending this week");
    expect(team.textContent).toContain("by Ali");
    const mine = screen.getByRole("list", { name: "My views" });
    expect(mine.textContent).toContain("My big shops");
    expect(mine.textContent).not.toContain("by ");
    // Built-in views are gone; the All merchants row stays.
    expect(screen.getByRole("button", { name: "All merchants" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /At Risk/ })).toBeNull();
  });

  it("keeps the Advanced filters in a view, and a view without any takes them off", async () => {
    const advanced = (order: "asked" | "stored") => {
      const line = { field: "orders", operator: "gt" as const, value: "5" };
      // The database hands a view's keys back in an order of its own.
      return order === "asked"
        ? { logic: "and" as const, groups: [{ logic: "and" as const, conditions: [line] }] }
        : { groups: [{ conditions: [{ value: "5", field: "orders", operator: "gt" as const }], logic: "and" as const }], logic: "and" as const };
    };
    served = [TRIALS, { ...BIG, filters: { ...BIG.filters, advancedFilters: advanced("stored") } }];
    await openMenu();
    fireEvent.click(screen.getByRole("button", { name: /^My big shops/ }));
    expect(store().advancedFilters).toEqual(advanced("asked"));

    const view = { filters: { ...BIG.filters, advancedFilters: advanced("stored") } };
    const now = { ...store(), advancedFilters: advanced("asked") };
    expect(viewMatchesFilters(view, now)).toBe(true);
    expect(viewMatchesFilters(BIG, now)).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: /^Saved views/ }));
    fireEvent.click(await screen.findByRole("button", { name: /^Trials ending this week/ }));
    expect(store().advancedFilters).toBeNull();
  });

  it("applies a view's filters and clears the rest", async () => {
    store().setPlanFilter("starter");
    store().setSearchQuery("kut");
    await openMenu();
    fireEvent.click(screen.getByRole("button", { name: /^Trials ending this week/ }));

    const s = store();
    expect(s.statusFilter).toBe("trial");
    expect(s.planFilter).toBeNull();
    expect(s.searchQuery).toBe("");
    expect(s.activeViewId).toBe(TRIALS.id);
    const bookmark = screen.getByRole("button", { name: "Saved views · Trials ending this week" });
    expect(bookmark.className).toContain("amber");
  });

  it("stops naming the view once a filter is changed by hand", async () => {
    await openMenu();
    fireEvent.click(screen.getByRole("button", { name: "My big shops" }));
    expect(screen.getByRole("button", { name: "Saved views · My big shops" })).toBeTruthy();
    // A status pill picked by hand, outside the menu.
    act(() => store().setStatusFilter("active"));
    expect(screen.getByRole("button", { name: "Saved views" }).className).not.toContain("amber");
  });

  it("saves the current filters under a name, unshared by default, and turns it on", async () => {
    store().setCityFilter("basra");
    store().setBalanceFilter("critical");
    await openMenu();
    const save = screen.getByRole("button", { name: "Save" });
    expect(save).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: /Share with team/ }).getAttribute("aria-pressed")).toBe("false");
    fireEvent.change(screen.getByLabelText("Save current filters"), { target: { value: "  Basra low wallets " } });
    fireEvent.click(save);

    await waitFor(() => expect(store().activeViewId).toBe("cccccccc-cccc-4ccc-8ccc-cccccccccccc"));
    const post = sent.find((s) => s.method === "POST");
    expect(post?.url).toBe("/api/merchants/saved-views");
    expect(post?.body).toMatchObject({
      name: "Basra low wallets",
      shared: false,
      filters: { cityFilter: "basra", balanceFilter: "critical", planFilter: null, searchQuery: "" },
    });
    expect((post?.body as { request_id: string }).request_id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("shares a view with the team when the toggle is on", async () => {
    await openMenu();
    fireEvent.click(screen.getByRole("button", { name: /Share with team/ }));
    expect(screen.getByRole("button", { name: /Share with team/ }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.change(screen.getByLabelText("Save current filters"), { target: { value: "Everyone" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(sent.some((s) => s.method === "POST")).toBe(true));
    expect(sent.find((s) => s.method === "POST")?.body).toMatchObject({ name: "Everyone", shared: true });
  });

  it("shows the server's refusal and keeps the name", async () => {
    nextPostAnswer = { status: 400, body: { error: "A view needs a name of 60 characters or fewer." } };
    await openMenu();
    fireEvent.change(screen.getByLabelText("Save current filters"), { target: { value: "Refused" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect((await screen.findByRole("alert")).textContent).toBe("A view needs a name of 60 characters or fewer.");
    expect(screen.getByLabelText("Save current filters")).toHaveProperty("value", "Refused");
    expect(store().activeViewId).toBeNull();
  });

  it("offers delete only on views the caller may delete", async () => {
    await openMenu();
    expect(screen.queryByRole("button", { name: "Delete view Trials ending this week" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Delete view My big shops" }));
    // One press asks; "No" keeps the view, "Yes, delete" deletes it.
    expect(screen.getByText("Delete this view?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "No" }));
    expect(sent.some((s) => s.method === "DELETE")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Delete view My big shops" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, delete" }));
    await waitFor(() => expect(sent.some((s) => s.method === "DELETE")).toBe(true));
    expect(sent.find((s) => s.method === "DELETE")?.url).toBe(`/api/merchants/saved-views/${BIG.id}`);
  });

  it("offers delete on a colleague's team view to a super admin", async () => {
    served = [{ ...TRIALS, can_delete: true }];
    await openMenu();
    expect(screen.getByRole("button", { name: "Delete view Trials ending this week" })).toBeTruthy();
  });

  it("says the views did not load, and still offers All merchants", async () => {
    readStatus = 500;
    renderMenu();
    fireEvent.click(screen.getByRole("button", { name: /^Saved views/ }));
    expect((await screen.findByRole("alert")).textContent).toContain("the saved views");
    expect(screen.getByRole("button", { name: "All merchants" })).toBeTruthy();
  });

  it("All merchants clears every filter and the active view", async () => {
    await openMenu();
    fireEvent.click(screen.getByRole("button", { name: "My big shops" }));
    fireEvent.click(screen.getByRole("button", { name: "Saved views · My big shops" }));
    fireEvent.click(screen.getByRole("button", { name: "All merchants" }));
    expect(store().planFilter).toBeNull();
    expect(store().activeViewId).toBeNull();
    expect(screen.getByRole("button", { name: "Saved views" }).className).not.toContain("amber");
  });
});

describe("views this browser kept before", () => {
  const LOCAL_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const local = {
    id: `view-${LOCAL_ID}`,
    name: "Old local view",
    filters: { ...NONE, cityFilter: "erbil" },
  };
  const builtIn = { id: "default-at-risk", name: "At Risk", filters: { ...NONE, healthFilter: "at_risk" }, isDefault: true };

  it("are uploaded once as my private views when the database has none of mine, then forgotten", async () => {
    served = [TRIALS];
    useAdminStore.setState({ savedViews: [builtIn, local] });
    renderMenu();

    await waitFor(() => expect(store().savedViews).toEqual([]));
    const posts = sent.filter((s) => s.method === "POST");
    expect(posts).toHaveLength(1);
    expect(posts[0].body).toEqual({
      name: "Old local view",
      filters: local.filters,
      shared: false,
      request_id: LOCAL_ID,
    });
  });

  it("stay in the browser when the upload fails, so the next visit tries again", async () => {
    served = [TRIALS];
    nextPostAnswer = { status: 400, body: { error: "Invalid input" } };
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    useAdminStore.setState({ savedViews: [builtIn, local] });
    renderMenu();

    await waitFor(() => expect(store().savedViews).toEqual([local]));
  });

  it("are not uploaded when the database already holds views of mine", async () => {
    useAdminStore.setState({ savedViews: [local] });
    await openMenu();
    expect(sent.some((s) => s.method === "POST")).toBe(false);
    expect(store().savedViews).toEqual([local]);
  });
});
