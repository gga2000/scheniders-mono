// @vitest-environment jsdom
// The lead page after a failed read again (staff console audit, round 13).
// A save refused over a colleague's lists reads the lead again; when that read
// failed, the page swapped the lead, and the form open on it with everything
// typed, for "Failed to load lead". The lead now stays, with a line that says
// the read failed and Try again; the error page is for a lead never read.
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Lead } from "@/types/leads";
import { LoadFailure } from "@/lib/load-failure";

const read = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));
vi.mock("next/navigation", () => ({ useParams: () => ({ id: "lead-1" }), useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/hooks/use-lead-detail", () => ({ useLeadDetail: () => read.current }));
vi.mock("@/lib/admin-fetch", () => ({ adminFetch: vi.fn(async () => new Response("[]")) }));
vi.mock("@/hooks/use-admin-auth", () => ({
  useAdminAuth: () => ({ role: "super_admin", user: { id: "u1", email: "a@b.co" } }),
  useCan: () => () => true,
}));

import { LeadDetailDesktop } from "./lead-detail-desktop";

const lead = {
  id: "lead-1",
  merchant_name: "Kawkab",
  management_name: null,
  platform: "instagram",
  status: "new",
  priority: "medium",
  tier: "bronze",
  lead_score: 40,
  score_breakdown: null,
  follower_count: 1200,
  avg_like_count: 30,
  avg_comments_count: 4,
  avg_view_count: 0,
  avg_order_count: 0,
  estimated_daily_orders: 2,
  estimated_monthly_revenue: 0,
  created_at: "2026-11-10T09:00:00Z",
  phone_numbers: [],
  tags: [],
  branches: [],
} as unknown as Lead;

const failed = Object.assign(new Error("Failed to load lead"), { status: 500 });

function show(state: Record<string, unknown>) {
  // Read at 20:00 in Baghdad (round 23: a failed read again says how old the page is).
  read.current = {
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
    isFetching: false,
    dataUpdatedAt: Date.parse("2026-11-22T17:00:00Z"),
    ...state,
  };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(createElement(QueryClientProvider, { client }, createElement(LeadDetailDesktop)));
}

afterEach(cleanup);

describe("the lead page after a failed read again", () => {
  it("keeps the lead on screen and says the read failed, with Try again", () => {
    show({ data: { lead, activities: [], follow_ups: [], social_links: [], competitors: [] }, isError: true, isRefetchError: true, error: failed });

    expect(screen.getByRole("heading", { name: "Kawkab" })).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toMatch(/^Could not refresh this lead\. This page is from (Sun 22 Nov, )?20:00\./);
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
    expect(screen.queryByText(/Could not load this lead/)).toBeNull();
  });

  // Round 14 (reliability new 2): a colleague deleted the lead while it was
  // open. Its read again answers 404, and "Try again" could never help.
  it("says the lead was deleted, with no Try again, when its read again finds it gone", () => {
    show({
      data: { lead, activities: [], follow_ups: [], social_links: [], competitors: [] },
      isError: true,
      isRefetchError: true,
      error: new LoadFailure(404, "lead"),
    });

    expect(screen.getByRole("heading", { name: "Kawkab" })).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toMatch(
      /^This lead was deleted\. Changes here can no longer be saved\. This page is from (Sun 22 Nov, )?20:00\.$/,
    );
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(screen.getByRole("link", { name: /Back to Leads/ })).toBeTruthy();
  });

  // Round 23: the never-read page said "Something went wrong. Please try
  // again later." with nothing to press; it is the console's load error now.
  it("shows the error page, with Try again, only for a lead that was never read", () => {
    show({ data: undefined, isError: true, error: failed });

    expect(screen.getByText(/Could not load this lead/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
    expect(screen.queryByText(/Please try again later/)).toBeNull();
  });

  it("says nothing extra while the lead reads fine", () => {
    show({ data: { lead, activities: [], follow_ups: [], social_links: [], competitors: [] } });

    expect(screen.queryByText(/Could not refresh/)).toBeNull();
  });
});

// Round 3 (r3-17): the lead page called the shop's estimated sales "Revenue
// Prediction ... potential revenue", which reads as money we would earn. Lead
// numbers calls the same figure "Est. monthly sales".
describe("the lead page's sales estimate", () => {
  it("says it is their sales, estimated, not our revenue", () => {
    show({ data: { lead: { ...lead, estimated_monthly_revenue: 1_200_000 }, activities: [], follow_ups: [], social_links: [], competitors: [] } });

    expect(screen.getByText("Their sales, estimated")).toBeTruthy();
    expect(screen.getByText("~1,200,000 IQD in sales a month")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/revenue/i);
  });
});

// Ali's board, idea 4: contact, next step and last touches first; the score once, folded.
describe("the lead page's first screen", () => {
  const show4 = () =>
    show({
      data: {
        lead: { ...lead, page_phone: "07701234567", platform_url: "https://instagram.com/kawkab" },
        activities: [
          { id: "a1", activity_type: "status_change", title: "Status changed", description: null, metadata: { from: "new", to: "contacted" }, created_at: "2026-11-20T09:00:00Z", created_by_user: { display_name: "Noor", email: "n@b.co" } },
        ],
        follow_ups: [{ id: "f1", title: "Send the price", scheduled_at: "2099-01-05T08:00:00Z", description: null, is_completed: false }],
        social_links: [],
        competitors: [],
      },
    });

  it("reaches the lead by phone, WhatsApp and their page, and names the next step and the last touches", () => {
    show4();
    expect(screen.getByRole("link", { name: /^Call/ }).getAttribute("href")).toBe("tel:07701234567");
    expect(screen.getByRole("link", { name: "WhatsApp" }).getAttribute("href")).toBe("https://wa.me/9647701234567");
    expect(screen.getByRole("link", { name: "Instagram page" }).getAttribute("href")).toBe("https://instagram.com/kawkab");
    expect(screen.getByText("Send the price")).toBeTruthy();
    expect(screen.getByText("New to Contacted")).toBeTruthy();
    expect(screen.getByText("Added to the leads")).toBeTruthy();
  });

  it("shows the score once, and opens what it is made of in place", () => {
    show4();
    expect(screen.getAllByText(/score/i)).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: /Score 40/ }));
    expect(screen.getByText("What the score is made of")).toBeTruthy();
    expect(screen.getByText("Responsiveness")).toBeTruthy();
  });

  it("keeps every other step and tab", () => {
    show4();
    for (const name of ["Build store", "Edit", "Add note", "Overview", "Activity", "Follow-ups", "Social", "Competitors", "Store"]) {
      expect(screen.getByRole("button", { name })).toBeTruthy();
    }
  });
});
