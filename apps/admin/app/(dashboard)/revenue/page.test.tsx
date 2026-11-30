// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

/*
 * Revenue r2, r3 (money desk): free days and credit above receipts are given
 * away, and a wallet below zero is fees not paid yet. Each is shown beside the
 * fees of its month and never added into them; the fee numbers still load
 * when the given-away read fails (before its migration is applied).
 */

const send = vi.hoisted(() => vi.fn());
vi.mock("@/lib/admin-fetch", () => ({ adminFetch: send }));
// The charts size themselves with a ResizeObserver, which jsdom lacks.
vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });

const { default: RevenuePage } = await import("./page");

const MONTHS = ["Jun 2026", "Jul 2026", "Aug 2026", "Sep 2026", "Oct 2026", "Nov 2026"];

const REVENUE = {
  mrrWaterfall: MONTHS.map((month) => ({ month, revenue: month === "Nov 2026" ? 10_160 : 0 })),
  otherCharges: 0,
  cohorts: [],
  ltvDistribution: [],
  topLTV: [],
  avgLTV: 0,
  revenueByPlan: [],
  monthLabels: MONTHS,
};

const GIVEN = {
  months: MONTHS.map((month) =>
    month === "Nov 2026"
      ? { month, gifts: 2, freeDays: 10, freeDaysWorthIqd: 3000, aboveReceiptCount: 1, aboveReceiptIqd: 5000 }
      : { month, gifts: 0, freeDays: 0, freeDaysWorthIqd: 0, aboveReceiptCount: 0, aboveReceiptIqd: 0 },
  ),
  owedNowIqd: 3450,
  owedShops: 1,
};

const answer = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));

function serve(given: () => Promise<Response>) {
  send.mockImplementation((url: string) => (url === "/api/revenue/given-away" ? given() : answer(REVENUE)));
}

const drawPage = () =>
  render(
    createElement(
      QueryClientProvider,
      { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) },
      createElement(RevenuePage),
    ),
  );

afterEach(() => {
  cleanup();
  send.mockReset();
});

describe("Revenue: what was given away and what is still owed", () => {
  it("shows the free days, their worth and credit above receipts beside the month's fees", async () => {
    serve(() => answer(GIVEN));
    drawPage();

    const card = await screen.findByTestId("revenue-given-away");
    const november = (await within(card).findByText("Nov 2026")).closest("tr");
    expect(november).not.toBeNull();
    if (!november) return;
    expect(within(november).getAllByRole("cell").map((cell) => cell.textContent)).toEqual([
      "Nov 2026",
      "10,160 IQD",
      "10 days in 2 gifts",
      "3,000 IQD",
      "5,000 IQD on 1 receipt",
    ]);
    const june = within(card).getByText("Jun 2026").closest("tr");
    expect(june && within(june).getAllByRole("cell").map((cell) => cell.textContent)).toEqual([
      "Jun 2026",
      "0 IQD",
      "None",
      "None",
      "None",
    ]);
  });

  it("says what shops below zero still owe beside this month's fees, and keeps it out of them", async () => {
    serve(() => answer(GIVEN));
    drawPage();

    expect(await screen.findByText("Still owed: 3,450 IQD (1 shop below zero)")).toBeTruthy();
    // The fee numbers are the fees alone: nothing given away or owed is added in.
    expect(screen.getAllByText("10,160 IQD").length).toBeGreaterThan(0);
    expect(screen.queryByText("13,610 IQD")).toBeNull();
    expect(screen.queryByText("18,160 IQD")).toBeNull();
  });

  it("still shows the fees when what was given away cannot be read", async () => {
    serve(() => answer({ error: "Failed to load what was given away" }, 500));
    drawPage();

    expect(await screen.findByText("Fees, this month so far")).toBeTruthy();
    expect(await screen.findByText(/Could not load what was given away/)).toBeTruthy();
    expect(screen.queryByText(/Still owed/)).toBeNull();
  });
});
