// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

/*
 * Today on the money desk (Ali's yes 29 Nov, r1): one Baghdad day's money by
 * how it came and by person, what was given away (never money in), receipts
 * waiting now, Previous and Next through the days, and the bell's money check.
 */

const send = vi.hoisted(() => vi.fn());
vi.mock("@/lib/admin-fetch", () => ({ adminFetch: send }));

const { TodayTab } = await import("./today-tab");

const ALI = "aaaaaaaa-0000-4000-8000-000000000001";

const person = {
  admin_user_id: ALI,
  name: "Ali",
  receipts_count: 2,
  receipts_iqd: 18000,
  by_hand_count: 1,
  by_hand_iqd: 5000,
  refused_count: 1,
  gifts_count: 1,
  gift_days: 7,
  gift_worth_iqd: 2100,
};

const dayOf = (day: string, over: Record<string, unknown> = {}) => ({
  day,
  today: "2026-11-29",
  total_iqd: 23000,
  by_source: [
    { source: "qi_card", count: 2, iqd: 18000 },
    { source: "by_hand", count: 1, iqd: 5000 },
  ],
  qi_test_reversed_iqd: 0,
  taken_back_iqd: 0,
  by_staff: [person],
  gifts: { count: 1, days: 7, worth_iqd: 2100 },
  refused_count: 1,
  above_receipt_iqd: 1000,
  waiting_now: 3,
  ...over,
});

const issue = (kind: string) => ({
  kind,
  tenant_id: "6d4e6d9b-eaf5-42f9-abd1-a8afee593d9d",
  display_id: 100095,
  business_name: "Kut Perfumes",
  ref: "w1",
  expected_iqd: 9000,
  found_iqd: 8000,
  at: "2026-11-29T09:00:00Z",
});

const closeOf = (day: string, over: Record<string, unknown> = {}) => ({
  day,
  ours: { qi: { in_iqd: 18000, waiting_iqd: 0, refused_iqd: 0 }, zain: { in_iqd: 0, waiting_iqd: 0, refused_iqd: 0 } },
  by_hand_iqd: 0,
  close: null,
  ...over,
});
const receiptOf = (id: string, shop: string, iqd: number, state: string) => ({
  id,
  tenant_id: `shop-${id}`,
  shop,
  app: "qi",
  state,
  iqd,
  sent_at: "2026-11-29T09:40:00Z",
  online: false,
  receipt_url: `https://files.test/${id}.jpg`,
  receipt_kind: "image",
});
let closes: ReturnType<typeof closeOf>[];
let receipts: ReturnType<typeof receiptOf>[];
let days: Record<string, ReturnType<typeof dayOf>>;
let issues: unknown[];
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const dayReads = () => send.mock.calls.map(([url]) => String(url)).filter((url) => url.startsWith("/api/money-desk/today"));

beforeEach(() => {
  days = { today: dayOf("2026-11-29"), "2026-11-28": dayOf("2026-11-28", { total_iqd: 9000, by_source: [{ source: "zain_cash", count: 1, iqd: 9000 }] }) };
  issues = [];
  receipts = [];
  closes = [closeOf("2026-11-28", { close: { qi_iqd: 43000, zain_iqd: 0, note: "Asked Kut Perfumes", closed_by: "Karrar", closed_at: "2026-11-28T19:05:00Z" } }), closeOf("2026-11-29")];
  send.mockImplementation((url: string) => {
    if (url === "/api/billing-check") return Promise.resolve(json({ trialsNotBilled: [], renewalsMissed: [], moneyIssues: issues }));
    if (url.startsWith("/api/money-desk/close")) {
      const day = new URL(url, "http://admin.test").searchParams.get("day") ?? "2026-11-29";
      return Promise.resolve(json({ day, today: "2026-11-29", days: closes, receipts }));
    }
    const asked = new URL(url, "http://admin.test").searchParams.get("day") ?? "today";
    const day = days[asked];
    return Promise.resolve(day ? json(day) : json({ error: "not in this test" }, 500));
  });
});

afterEach(() => {
  cleanup();
  send.mockReset();
});

const drawTab = () =>
  render(
    createElement(
      QueryClientProvider,
      { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) },
      createElement(TodayTab),
    ),
  );

describe("one day's money", () => {
  it("shows today's money in, every source in order, the rest of the day and each person", async () => {
    drawTab();
    expect((await screen.findByTestId("today-day")).textContent).toBe("Today, 29 Nov");
    expect(screen.getByTestId("today-total").textContent).toBe("23,000 IQD");
    const sources = within(screen.getByTestId("today-sources"))
      .getAllByRole("row")
      .map((row) => Array.from(row.querySelectorAll("td")).map((cell) => cell.textContent));
    expect(sources).toEqual([
      ["Qi Card receipts", "2", "18,000 IQD"],
      ["Zain Cash receipts", "0", "0 IQD"],
      ["Qi Card in the app", "0", "0 IQD"],
      ["Added by staff", "1", "5,000 IQD"],
      ["Other", "0", "0 IQD"],
    ]);

    const facts = within(screen.getByTestId("today-facts"));
    expect(facts.getByText("Receipts refused").nextElementSibling?.textContent).toBe("1");
    expect(facts.getByText("Credited above receipts").nextElementSibling?.textContent).toBe("1,000 IQD");
    expect(facts.getByText("Given away: free days").nextElementSibling?.textContent).toBe("7 daysin 1 gift");
    expect(facts.getByText("Given away: worth").nextElementSibling?.textContent).toBe("2,100 IQD");
    expect(facts.getByText("Receipts waiting now").nextElementSibling?.textContent).toBe("3");

    const ali = within(screen.getByTestId("today-by-staff")).getByText("Ali").closest("tr") as HTMLElement;
    expect(Array.from(ali.querySelectorAll("td")).map((cell) => cell.textContent)).toEqual([
      "Ali",
      "218,000 IQD",
      "15,000 IQD",
      "1",
      "7 days2,100 IQD",
    ]);
    expect(dayReads()).toEqual(["/api/money-desk/today"]);
  });

  it("says the Qi test payments taken back, left out of the total", async () => {
    days.today = dayOf("2026-11-29", { qi_test_reversed_iqd: 1000 });
    drawTab();
    expect(await screen.findByText("Qi test payments taken back this day: 1,000 IQD, left out of the total.")).toBeTruthy();
  });

  it("says the top-ups staff took back, left out of the total", async () => {
    days.today = dayOf("2026-11-29", { taken_back_iqd: 50_000 });
    drawTab();
    expect(await screen.findByText("Top-ups staff took back this day: 50,000 IQD, left out of the total.")).toBeTruthy();
  });

  it("says no one on the team did anything with money on a quiet day", async () => {
    days.today = dayOf("2026-11-29", { by_staff: [] });
    drawTab();
    expect(await screen.findByText(/No one on the team added money, refused a receipt or gave free days this day/)).toBeTruthy();
    expect(screen.queryByTestId("today-by-staff")).toBeNull();
  });

  it("walks to the day before and back, with Next off on today", async () => {
    drawTab();
    await screen.findByTestId("today-day");
    expect((screen.getByRole("button", { name: "Next" }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    await waitFor(() => expect(screen.getByTestId("today-day").textContent).toBe("28 Nov 2026"));
    expect(dayReads()).toContain("/api/money-desk/today?day=2026-11-28");
    expect(screen.getByTestId("today-total").textContent).toBe("9,000 IQD");
    expect((screen.getByRole("button", { name: "Next" }) as HTMLButtonElement).disabled).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(screen.getByTestId("today-day").textContent).toBe("Today, 29 Nov"));
    expect(dayReads().filter((url) => url.includes("day=2026-11-29"))).toEqual([]);
  });

  it("says it could not read the day, with a way to try again", async () => {
    days = {};
    drawTab();
    expect(await screen.findByText(/Could not load the day's money/)).toBeTruthy();
  });
});

describe("the money check line", () => {
  it("says 0 problems when the check finds none, a converted lead's month not counting", async () => {
    issues = [issue("month_from_lead")];
    drawTab();
    const line = await screen.findByTestId("today-money-check");
    await waitFor(() => expect(line.textContent).toContain("Money check: 0 problems"));
    // When it ran, and what it covers, gifts included (r4).
    expect(within(line).getByTestId("today-money-check-run").textContent).toMatch(
      /^Checked at \d{2}:\d{2}\. It checks fees, months, wallets, messages, transfers and gifts, every hour as well\.$/,
    );
    expect(within(line).queryByTestId("billing-check-alert")).toBeNull();
  });

  it("counts the problems and shows the bell's own row for them", async () => {
    issues = [issue("wallet_sum"), issue("fee_twice")];
    drawTab();
    const line = await screen.findByTestId("today-money-check");
    await waitFor(() => expect(line.textContent).toContain("Money check: 2 problems"));
    expect(within(line).getByTestId("billing-check-alert")).toBeTruthy();
  });
});

describe("close the day", () => {
  const posts = () => send.mock.calls.filter(([url, init]) => url === "/api/money-desk/close" && init?.method === "POST").map(([, init]) => JSON.parse(init.body));

  it("checks each app beside its own receipts, says what a difference means, and sends whole dinars", async () => {
    drawTab();
    const qi = await screen.findByLabelText("Qi Card: what the app says, in IQD");
    const press = within(screen.getByTestId("close-day")).getByRole("button", { name: "Type both figures first" }) as HTMLButtonElement;
    expect(press.disabled).toBe(true);
    // One order at a time: the day still runs, so the dark card says to wait, and nothing beside it says to type.
    expect(screen.getByTestId("close-verdict").textContent).toContain("Sunday is not over yetBest closed tomorrow morning.");
    expect(screen.queryByTestId("close-yesterday")).toBeNull();

    fireEvent.change(qi, { target: { value: "٤٣٠٠٠" } });
    expect((qi as HTMLInputElement).value).toBe("43,000");
    // What keeps the button dead is in words over it, and on it.
    expect(screen.getByTestId("close-verdict").textContent).toContain("Zain Cash is left");
    expect(press.textContent).toBe("Type Zain Cash first");
    expect(screen.getByTestId("close-qi").textContent).toContain("Someone may have paid and sent no receipt.");
    expect(press.disabled).toBe(true);

    fireEvent.change(screen.getByLabelText("Zain Cash: what the app says, in IQD"), { target: { value: "0" } });
    expect(screen.getByTestId("close-zain").textContent).toContain("Matches");
    const verdict = screen.getByTestId("close-verdict").textContent;
    expect(verdict).toContain("+25,000 IQD");
    // Both sides of the difference stand under it.
    expect(verdict).toContain("The two apps43,000 IQD");
    // Today still runs, and the button says so.
    expect(press.textContent).toBe("Close Sunday before it ends");
    fireEvent.click(press);
    await waitFor(() => expect(posts()).toEqual([{ day: "2026-11-29", qi_iqd: 43000, zain_iqd: 0, note: null }]));
  });

  it("lists the day's receipts, and points at the one as large as the difference", async () => {
    receipts = [receiptOf("a", "Kut Perfumes", 9000, "in"), receiptOf("b", "ساعات بابل", 25000, "refused"), receiptOf("c", "Tigris Watches", 9000, "in")];
    drawTab();
    fireEvent.change(await screen.findByLabelText("Qi Card: what the app says, in IQD"), { target: { value: "43000" } });
    fireEvent.change(screen.getByLabelText("Zain Cash: what the app says, in IQD"), { target: { value: "0" } });
    const qi = within(screen.getByTestId("close-qi"));
    expect(screen.getByPlaceholderText("Why is there a difference? (optional)")).toBeTruthy();
    const list = qi.getByRole("button", { name: /^Receipts/ });
    expect(list.textContent).toContain("Same as the difference");
    expect(qi.queryByRole("list")).toBeNull();
    fireEvent.click(list);
    const lines = within(qi.getByRole("list")).getAllByRole("listitem");
    expect(lines.map((line) => line.textContent?.includes("same as the difference"))).toEqual([false, true, false]);
    expect(lines[1].textContent).toContain("Sent 12:40, refused");
    expect(within(lines[1]).getByRole("link", { name: "ساعات بابل" }).getAttribute("href")).toBe("/merchants/shop-b");
    // No receipt in the other app: nothing to open there.
    expect(within(screen.getByTestId("close-zain")).queryByRole("button")).toBeNull();
  });

  it("opens the photo of the receipt the difference is about, from the words themselves", async () => {
    receipts = [receiptOf("b", "ساعات بابل", 25000, "refused")];
    drawTab();
    fireEvent.change(await screen.findByLabelText("Qi Card: what the app says, in IQD"), { target: { value: "43000" } });
    const qi = within(screen.getByTestId("close-qi"));
    expect(screen.getByTestId("close-qi").textContent).toContain("We refused a receipt for 25,000 IQD, the same as the difference.");
    fireEvent.click(qi.getByRole("button", { name: "Open receipt: ساعات بابل" }));
    const photo = await screen.findByRole("dialog", { name: "Receipt from ساعات بابل" });
    expect(photo.querySelector("img")?.getAttribute("src")).toBe("https://files.test/b.jpg");
  });

  it("keeps a receipt nobody checked in sight, also when everything matches, and names a finished day", async () => {
    closes = [closeOf("2026-11-28", { ours: { qi: { in_iqd: 18000, waiting_iqd: 25000, refused_iqd: 0 }, zain: { in_iqd: 0, waiting_iqd: 0, refused_iqd: 0 } } }), closeOf("2026-11-29")];
    receipts = [receiptOf("a", "Kut Perfumes", 18000, "in"), receiptOf("w", "Tigris Watches", 25000, "waiting")];
    drawTab();
    fireEvent.click(await screen.findByRole("button", { name: "28 Nov: not closed" }));
    await screen.findByText("Sat 28 Nov, by the date on each receipt");
    expect(screen.getByTestId("close-verdict").textContent).toContain("Saturday is not closed yet");
    fireEvent.change(screen.getByLabelText("Qi Card: what the app says, in IQD"), { target: { value: "18000" } });
    fireEvent.change(screen.getByLabelText("Zain Cash: what the app says, in IQD"), { target: { value: "0" } });
    expect(screen.getByTestId("close-verdict").textContent).toContain("It matches");
    // Said once, over the button, with the way to it.
    expect(screen.getByTestId("close-qi").textContent).not.toContain("waits to be checked");
    const left = within(screen.getByTestId("close-unchecked"));
    expect(left.getByText("A receipt for 25,000 IQD is not checked yet, so it is not counted. Check it before you close.")).toBeTruthy();
    expect(left.getByRole("link", { name: "Open the receipts" }).getAttribute("href")).toBe("/payments");
    // It warns, it does not stop: what is approved later is counted on its own day all the same.
    expect((screen.getByRole("button", { name: "Close Saturday" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("never closes on something that is not an amount", async () => {
    drawTab();
    fireEvent.change(await screen.findByLabelText("Qi Card: what the app says, in IQD"), { target: { value: "18k?" } });
    fireEvent.change(screen.getByLabelText("Zain Cash: what the app says, in IQD"), { target: { value: "0" } });
    expect(screen.getByText("Digits only, such as 25,000.")).toBeTruthy();
    expect((within(screen.getByTestId("close-day")).getByRole("button", { name: "Type Qi Card first" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("shows a closed day with who closed it, and opens it to correct", async () => {
    drawTab();
    fireEvent.click(await screen.findByRole("button", { name: "28 Nov: closed with a difference" }));
    await screen.findByText(/Closed by Karrar/);
    expect(screen.getByTestId("close-qi").textContent).toContain("+25,000 IQD");
    expect(screen.getByTestId("close-verdict").textContent).toContain("+25,000 IQD");
    expect(screen.getByText("Asked Kut Perfumes")).toBeTruthy();
    expect(dayReads()).toContain("/api/money-desk/today?day=2026-11-28");

    fireEvent.click(screen.getByRole("button", { name: "Change the numbers" }));
    expect((screen.getByLabelText("Qi Card: what the app says, in IQD") as HTMLInputElement).value).toBe("43,000");
    expect(screen.getByRole("button", { name: "Save the new numbers" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByText(/Closed by Karrar/)).toBeTruthy();
  });

  it("points at yesterday while it is still open", async () => {
    closes = [closeOf("2026-11-28"), closeOf("2026-11-29")];
    drawTab();
    expect((await screen.findByTestId("close-yesterday")).textContent).toContain("Yesterday is not closed yet.");
    fireEvent.click(screen.getByRole("button", { name: "Close yesterday" }));
    await waitFor(() => expect(dayReads()).toContain("/api/money-desk/today?day=2026-11-28"));
    await waitFor(() => expect(screen.queryByTestId("close-yesterday")).toBeNull());
  });
});
