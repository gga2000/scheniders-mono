// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

/*
 * Staff console audit N7 and r3-9 (#1500): Health said "Low balance" and
 * "7/10" where Merchants says "Wallet under 5,000 IQD" and scores health out
 * of 100. Seen live after #1500: "Short by -5,000 IQD" said the shortfall
 * twice. Health now speaks the Merchants words, and the shortfall once.
 */

const send = vi.hoisted(() => vi.fn());
vi.mock("@/lib/admin-fetch", () => ({ adminFetch: send }));
vi.mock("@/hooks/use-admin-auth", () => ({ useCan: () => () => true }));

const lang = vi.hoisted(() => ({ value: "en" as "en" | "ar" }));
vi.mock("@/lib/console-lang", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/console-lang")>()),
  useMerchantsLang: () => [lang.value, () => {}],
}));

const { default: HealthPage } = await import("./page");

const HEALTH = {
  platformHealth: { totalTenants: 2, activeTenants: 1, trialTenants: 1, suspendedTenants: 0, ordersLast24h: 1 },
  riskIndicators: [
    {
      tenant_id: "t-1", display_id: 100200, business_name: "Kut Perfumes", risk_score: 8, reasons: ["wallet_low", "no_orders"],
      balance_iqd: 0, threshold_iqd: 5000, plan: "starter", owner_phone: "07701234567", called_today: null as unknown,
    },
  ],
  lowBalanceWallets: [{ tenant_id: "t-1", business_name: "Kut Perfumes", balance_iqd: 0, threshold_iqd: 5000 }],
  tenantGrowth: { thisMonth: 1, lastMonth: 0 },
};

const json = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
/** The health read answers `health`; the WhatsApp texts are the built-in ones. */
const answers = (health: unknown) => send.mockImplementation((url: string) => json(url === "/api/health" ? health : { texts: [] }));

afterEach(() => {
  cleanup();
  send.mockReset();
  lang.value = "en";
});

describe("the Health page's words", () => {
  it("names the wallet problem as Merchants does, scores risk out of 10 in words, and says the shortfall once", async () => {
    answers(HEALTH);
    render(createElement(QueryClientProvider, { client: new QueryClient() }, createElement(HealthPage)));
    expect(await screen.findByText("Risk 8 of 10")).toBeTruthy();
    expect(screen.getByText("Wallets under their alert amount")).toBeTruthy();
    expect(screen.getByText("1 shop needs a look: 1 at risk, 1 wallet under its alert amount")).toBeTruthy();
    const main = document.body.textContent ?? "";
    expect(main).not.toContain("/10");
    expect(main).not.toContain("Low balance");
    expect(main).not.toContain("-5,000");
    expect(screen.getAllByText("5,000 IQD").length).toBe(2);
  });

  // r3-9: a shop listed at the lowest score, 3, had a green bar, as if safe.
  it("paints no listed shop green", async () => {
    const lowest = { ...HEALTH.riskIndicators[0], risk_score: 3, reasons: ["wallet_low"] };
    answers({ ...HEALTH, riskIndicators: [lowest] });
    render(createElement(QueryClientProvider, { client: new QueryClient() }, createElement(HealthPage)));
    expect(await screen.findByText("Risk 3 of 10")).toBeTruthy();
    const bar = document.querySelector<HTMLElement>('[style*="width: 30%"]');
    expect(bar?.className).toContain("bg-amber-400");
    expect(document.querySelector('[class*="bg-green-500"]')).toBeNull();
  });

  // Round 19 (UX new 8): the status bar was drawn only once the read landed,
  // and pushed every number under it down 70 to 90 px.
  it("holds the status bar's place, and each note's line, while the read runs", async () => {
    let answer: (res: Response) => void = () => {};
    send.mockImplementation((url: string) => (url === "/api/health" ? new Promise<Response>((resolve) => (answer = resolve)) : json({ texts: [] })));
    render(createElement(QueryClientProvider, { client: new QueryClient() }, createElement(HealthPage)));

    const waiting = screen.getByRole("status");
    expect(waiting.textContent).toBe("Checking shops...");
    const numbers = screen.getByRole("region", { name: "Shop health numbers" });
    expect(waiting.compareDocumentPosition(numbers) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Four numbers and the two notes under them, each "..." while it loads.
    expect(within(numbers).getAllByText("...").length).toBe(6);

    answer(new Response(JSON.stringify(HEALTH), { status: 200 }));
    expect(await screen.findByText("1 shop needs a look: 1 at risk, 1 wallet under its alert amount")).toBeTruthy();
    expect(screen.queryByText("Checking shops...")).toBeNull();
    expect(within(numbers).getByText("50% of 2 shops")).toBeTruthy();
    expect(within(numbers).getByText("0 last month")).toBeTruthy();
  });
});

describe("the call list", () => {
  const [shop] = HEALTH.riskIndicators;
  const page = () => render(createElement(QueryClientProvider, { client: new QueryClient() }, createElement(HealthPage)));

  it("dials and opens the call form in one press, saves through the shop's call log, and then shows who called", async () => {
    let health: unknown = HEALTH;
    send.mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === "POST") {
        health = { ...HEALTH, riskIndicators: [{ ...shop, called_today: { by: "Noor", at: "2026-11-16T09:05:00Z", outcome: "no_answer" } }] };
        return json({ success: true, call: { call_id: "c" } });
      }
      return json(url === "/api/health" ? health : { texts: [] });
    });
    page();
    expect(await screen.findByText("1 shop to call")).toBeTruthy();
    const dial = screen.getByRole("link", { name: "Call" });
    expect(dial.getAttribute("href")).toBe("tel:+9647701234567");
    fireEvent.click(dial);
    fireEvent.click(await screen.findByRole("radio", { name: "No answer" }));
    fireEvent.click(screen.getByRole("button", { name: "Save the call" }));

    expect(await screen.findByText("Every shop was called today")).toBeTruthy();
    expect(screen.getByText("Noor")).toBeTruthy();
    expect(screen.getByText("12:05")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Call again" })).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole("button", { name: "Save the call" })).toBeNull());
    const posts = send.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === "POST");
    expect(posts.map(([url]) => url)).toEqual(["/api/merchants/t-1/window/calls"]);
  });

  it("says a shop has no phone and offers opening it, with no dead button", async () => {
    answers({ ...HEALTH, riskIndicators: [{ ...shop, owner_phone: null }] });
    page();
    expect(await screen.findByText("No phone")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Open shop" }).getAttribute("href")).toBe("/merchants/t-1");
    expect(document.querySelector('a[href^="tel:"], a[href*="wa.me"]')).toBeNull();
  });

  it("reads in Arabic, left to right", async () => {
    lang.value = "ar";
    answers(HEALTH);
    page();
    expect(await screen.findByText("باقي متجر واحد للاتصال")).toBeTruthy();
    expect(screen.getByText("ماكو طلبات من 30 يوم")).toBeTruthy();
    expect(document.querySelector("[dir]")).toBeNull();
  });
});
