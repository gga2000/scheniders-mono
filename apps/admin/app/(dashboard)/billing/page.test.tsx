// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

/*
 * Round 17 (Workflow new 4): Quick Top-Up kept the last press's answer under
 * the form. A refusal for one shop sat under the next shop's sentence, and a
 * change made while a top-up ran was named on the button, then wiped by the
 * answer. A change to the form now clears the last answer, and the form is
 * held while a top-up runs.
 */

const send = vi.hoisted(() => vi.fn());
vi.mock("@/lib/admin-fetch", () => ({ adminFetch: send }));
vi.mock("@/hooks/use-admin-auth", () => ({ useCan: () => () => true, useAdminAuth: () => ({ isLoading: false }) }));
vi.mock("@/components/shared/export-button", () => ({ ExportButton: () => null }));

const { default: BillingPage } = await import("./page");
const { keptRequestIds, requestKey, shopKey } = await import("@/lib/request-ids");

const KUT = "6d4e6d9b-eaf5-42f9-abd1-a8afee593d9d";
const DEMO = "0b9f1c2e-3a4d-4e5f-8a6b-7c8d9e0f1a2b";

const wallet = (tenant_id: string, business_name: string, balance_iqd: number) => ({
  tenant_id,
  business_name,
  plan: "starter",
  status: "active",
  balance_iqd,
  threshold_iqd: 5000,
  total_charged_iqd: 0,
  total_topped_up_iqd: 0,
});
const BILLING = {
  wallets: [wallet(KUT, "Kut Perfumes", 43800), wallet(DEMO, "Demo Shop", 0)],
  recentTransactions: [],
  summary: { totalBalance: 43800, totalCharged: 0, totalToppedUp: 0, lowBalanceCount: 1 },
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

/** Answers the page's read, and hands each top-up to `topUp`. */
function serve(topUp: () => Promise<Response>) {
  send.mockImplementation((url: string, init?: RequestInit) =>
    init?.method === "POST" ? topUp() : Promise.resolve(json(BILLING)),
  );
}

async function fill(shop: string, amount: string) {
  render(createElement(QueryClientProvider, { client: new QueryClient() }, createElement(BillingPage)));
  await screen.findByRole("option", { name: /Kut Perfumes/ });
  const select = screen.getByDisplayValue("Select merchant...") as HTMLSelectElement;
  fireEvent.change(select, { target: { value: shop } });
  fireEvent.change(screen.getByPlaceholderText("Custom amount"), { target: { value: amount } });
  fireEvent.change(screen.getByPlaceholderText("e.g. Qi transfer, receipt 12"), { target: { value: "Qi transfer, receipt 12" } });
  return select;
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  send.mockReset();
});

describe("Quick Top-Up after a press", () => {
  it("drops a refusal once the shop is changed, so it is not read as about the next shop", async () => {
    serve(() => Promise.resolve(json({ error: "This shop has no wallet yet." }, 404)));
    const select = await fill(DEMO, "25000");
    fireEvent.click(screen.getByRole("button", { name: "Add 25,000 IQD" }));
    expect(await screen.findByText("This shop has no wallet yet.")).toBeTruthy();
    fireEvent.change(select, { target: { value: KUT } });
    expect(screen.getByText("Adds 25,000 IQD to Kut Perfumes. Its wallet holds 43,800 IQD now.")).toBeTruthy();
    expect(screen.queryByText("This shop has no wallet yet.")).toBeNull();
  });

  it("drops the last success once a new top-up is started", async () => {
    serve(() => Promise.resolve(json({ newBalance: 93800 })));
    await fill(KUT, "50000");
    fireEvent.click(screen.getByRole("button", { name: "Add 50,000 IQD" }));
    expect(await screen.findByText(/Added 50,000 IQD to Kut Perfumes\. Wallet now 93,800 IQD\./)).toBeTruthy();
    fireEvent.change(screen.getByDisplayValue("Select merchant..."), { target: { value: DEMO } });
    expect(screen.queryByText(/Added 50,000 IQD/)).toBeNull();
  });

  it("says what the wallet holds after the top-up paid a waiting month, not the credit's own balance", async () => {
    serve(() => Promise.resolve(json({ newBalance: 25000, walletNow: 16000 })));
    await fill(KUT, "25000");
    fireEvent.click(screen.getByRole("button", { name: "Add 25,000 IQD" }));
    expect(await screen.findByText(/Added 25,000 IQD to Kut Perfumes\. Wallet now 16,000 IQD\./)).toBeTruthy();
  });

  it("holds the form while a top-up runs, so nothing typed then is lost", async () => {
    let answer: (res: Response) => void = () => {};
    serve(() => new Promise<Response>((resolve) => (answer = resolve)));
    const select = await fill(KUT, "50000");
    fireEvent.click(screen.getByRole("button", { name: "Add 50,000 IQD" }));
    await waitFor(() => expect(select.disabled).toBe(true));
    expect((screen.getByPlaceholderText("Custom amount") as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByPlaceholderText("e.g. Qi transfer, receipt 12") as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "250,000" }) as HTMLButtonElement).disabled).toBe(true);
    answer(json({ newBalance: 93800 }));
    await waitFor(() => expect(select.disabled).toBe(false));
    expect(send.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(1);
  });
});

/*
 * Round 21 (structure new 2, UX new 9): a gateway's 504 with a text body made
 * Quick Top-Up show the JSON parser's words, and a retry the server had done
 * already read "Added 50,000 IQD", so a second cash receipt got written down.
 */
describe("Quick Top-Up when the answer is lost or repeated", () => {
  const ANSWER_LOST = "No answer came back, so this may have been done. Check the shop before trying again.";

  it("says the answer was lost, not a parser's words, on a 504 with a text body", async () => {
    serve(() => Promise.resolve(new Response("An error occurred with your deployment", { status: 504 })));
    await fill(KUT, "50000");
    fireEvent.click(screen.getByRole("button", { name: "Add 50,000 IQD" }));
    expect(await screen.findByText(ANSWER_LOST)).toBeTruthy();
    expect(screen.queryByText(/JSON/)).toBeNull();
  });

  it("says the answer was lost when the connection drops", async () => {
    serve(() => Promise.reject(new TypeError("Failed to fetch")));
    await fill(KUT, "50000");
    fireEvent.click(screen.getByRole("button", { name: "Add 50,000 IQD" }));
    expect(await screen.findByText(ANSWER_LOST)).toBeTruthy();
  });

  it("keeps a lost top-up's id where the shop page's Add money finds it", async () => {
    serve(() => Promise.resolve(new Response("upstream timed out", { status: 504 })));
    await fill(KUT, "50000");
    fireEvent.click(screen.getByRole("button", { name: "Add 50,000 IQD" }));
    await screen.findByText(ANSWER_LOST);
    const posted = send.mock.calls.find(([, init]) => init?.method === "POST");
    const sent = JSON.parse(String((posted?.[1] as RequestInit).body)).request_id;
    // Add money on Kut's page asks for the id of "Kut, 50,000" the same way.
    expect(keptRequestIds("topup").idFor(requestKey(shopKey(KUT), 50000))).toBe(sent);
  });

  it("says a repeat was not added again, without the balance of that first time", async () => {
    // The answer carries the balance right after the first credit; money may
    // have moved since, so the sentence must not call it the wallet now.
    serve(() => Promise.resolve(json({ success: true, newBalance: 93800, duplicate: true })));
    await fill(KUT, "50000");
    fireEvent.click(screen.getByRole("button", { name: "Add 50,000 IQD" }));
    expect(
      await screen.findByText("50,000 IQD was already added to Kut Perfumes, so it was not added again."),
    ).toBeTruthy();
    expect(screen.queryByText(/^Added 50,000 IQD/)).toBeNull();
    expect(screen.queryByText(/Wallet now/)).toBeNull();
  });
});

/*
 * Round 22 (R3-10): Wallets re-reads every minute. A failed re-read kept the
 * last balances and said nothing, so staff read them as now.
 */
describe("Wallets after a failed re-read", () => {
  it("keeps the wallets and says they are from the last read that worked", async () => {
    let reads = 0;
    send.mockImplementation(() =>
      reads++ === 0 ? Promise.resolve(json(BILLING)) : Promise.reject(new TypeError("Failed to fetch")),
    );
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(createElement(QueryClientProvider, { client }, createElement(BillingPage)));
    await screen.findByRole("option", { name: /Kut Perfumes/ });
    expect(screen.queryByText(/Could not refresh/)).toBeNull();

    await act(() => client.refetchQueries());

    expect(await screen.findByText(/^Could not refresh the wallets\. These numbers are from \d\d:\d\d\.$/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
    expect(screen.getByRole("option", { name: /Kut Perfumes/ })).toBeTruthy();
  });
});
