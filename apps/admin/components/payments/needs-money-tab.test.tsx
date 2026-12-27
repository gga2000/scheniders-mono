// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

/*
 * Needs money on the money desk (Ali's yes 29 Nov, n1, n2, n4): the shops
 * that need money, most urgent first, why, the WhatsApp reminder from a row
 * (noted on the shop), and Add money by hand for a super admin, with the
 * shop page's own form.
 */

const send = vi.hoisted(() => vi.fn());
vi.mock("@/lib/admin-fetch", () => ({ adminFetch: send }));
const auth = vi.hoisted(() => ({ role: "support_staff" as "support_staff" | "super_admin" | null }));
vi.mock("@/hooks/use-admin-auth", () => ({ useAdminAuth: () => ({ role: auth.role, user: null }) }));

const { NeedsMoneyTab } = await import("./needs-money-tab");

const KUT = "6d4e6d9b-eaf5-42f9-abd1-a8afee593d9d";
const NAJAF = "7d4e6d9b-eaf5-42f9-abd1-a8afee593d9d";

const SHOP = {
  tenant_id: KUT,
  display_id: 100095,
  business_name: "Kut Perfumes",
  contact_phone: "0770 123 4567",
  status: "active",
  plan: "starter",
  price_iqd: 9000,
  balance_iqd: -3450,
  owed_iqd: 3450,
  short_iqd: 12450,
  daily_spend_iqd: 120,
  renews_at: "2026-12-03T05:00:00Z",
  renewal_off: false,
  on_trial: false,
  lock_reason: "unpaid" as string | null,
  lock_since: "2026-11-27T05:00:00Z" as string | null,
  reasons: ["locked", "debt"] as string[],
  debt_since: "2026-11-26T10:00:00Z" as string | null,
  pending_receipt_iqd: 9000 as number | null,
  last_topup: { at: "2026-11-20T10:00:00Z", amount_iqd: 25000 } as { at: string; amount_iqd: number } | null,
  last_reminder: { at: "2026-11-29T16:40:00Z", by: "Noor" } as { at: string; by: string } | null,
};
const LOW = {
  ...SHOP,
  tenant_id: NAJAF,
  display_id: 100101,
  business_name: "Najaf Gifts",
  contact_phone: null as string | null,
  balance_iqd: 300,
  owed_iqd: 0,
  short_iqd: null,
  daily_spend_iqd: 200,
  lock_reason: null,
  lock_since: null,
  reasons: ["running_low"],
  debt_since: null,
  pending_receipt_iqd: null,
  last_topup: null,
  last_reminder: null,
};

let shops: unknown[];
let answers: Record<string, () => Response>;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const posts = (path: string) =>
  send.mock.calls
    .filter(([url, init]) => init?.method === "POST" && String(url) === path)
    .map(([, init]) => JSON.parse(String(init?.body)));
const reads = () => send.mock.calls.filter(([url, init]) => !init?.method && String(url) === "/api/money-desk/needs-money").length;

beforeEach(() => {
  shops = [SHOP, LOW];
  answers = {};
  send.mockImplementation((url: string, init?: RequestInit) => {
    if (init?.method === "POST") {
      const answer = answers[url];
      return Promise.resolve(answer ? answer() : json({ error: "not in this test" }, 500));
    }
    return Promise.resolve(json({ checked_at: "2026-11-29T17:00:00Z", shops }));
  });
});

afterEach(() => {
  cleanup();
  send.mockReset();
  auth.role = "support_staff";
});

const drawTab = () => render(createElement(QueryClientProvider, { client: new QueryClient() }, createElement(NeedsMoneyTab)));
const rowOf = async (name: string) => (await screen.findByText(name)).closest("tr") as HTMLElement;

describe("the shops that need money", () => {
  it("lists each shop with its wallet, why, its waiting receipt, last top-up and last reminder", async () => {
    drawTab();
    const kut = await rowOf("Kut Perfumes");
    expect(within(kut).getByText("Kut Perfumes").getAttribute("href")).toBe(`/merchants/${KUT}`);
    expect(within(kut).getByText("#100095")).toBeTruthy();
    const wallet = within(kut).getByText("\u200E-3,450 IQD");
    expect(wallet.className).toContain("ink-red");
    expect(within(kut).getByText("Locked since 27 Nov (month unpaid)")).toBeTruthy();
    expect(within(kut).getByText("Owes 3,450 since 26 Nov")).toBeTruthy();
    expect(within(kut).getByText("9,000 IQD")).toBeTruthy();
    expect(within(kut).getByText("25,000 IQD")).toBeTruthy();
    const reminder = within(kut).getByTestId("needs-money-last-reminder");
    expect(within(reminder).getByText("Sun 29 Nov")).toBeTruthy();
    expect(within(reminder).getByText("by Noor")).toBeTruthy();
    // 16:40 UTC is 19:40 in Baghdad; the hour shows on hover.
    expect(within(reminder).getByTitle("Sun 29 Nov, 19:40")).toBeTruthy();

    const najaf = await rowOf("Najaf Gifts");
    expect(within(najaf).getByText("300 IQD").className).not.toContain("ink-red");
    expect(within(najaf).getByText("Runs out in about 2 days")).toBeTruthy();
    expect(within(najaf).getByText("No reminder yet")).toBeTruthy();
    expect(screen.getAllByTestId("needs-money-row").map((row) => within(row).getAllByRole("link")[0]?.textContent)).toEqual([
      "Kut Perfumes",
      "Najaf Gifts",
    ]);
  });

  it("tags a shop that is on hold, paused or cancelled, and not one that is running", async () => {
    const owing = { ...LOW, balance_iqd: -2000, owed_iqd: 2000, short_iqd: 2000, reasons: ["debt"], debt_since: "2026-11-28T10:00:00Z" };
    shops = [
      { ...owing, tenant_id: "a1", business_name: "Hold Shop", status: "suspended" },
      { ...owing, tenant_id: "a2", business_name: "Paused Shop", status: "limited" },
      { ...owing, tenant_id: "a3", business_name: "Closed Shop", status: "cancelled" },
      { ...owing, tenant_id: "a4", business_name: "Paying Shop", status: "active" },
      { ...owing, tenant_id: "a5", business_name: "Trial Shop", status: "trial" },
    ];
    drawTab();
    const tag = async (name: string) => within(await rowOf(name)).queryByTestId("needs-money-stopped")?.textContent ?? null;
    expect(await tag("Hold Shop")).toBe("On hold");
    expect(await tag("Paused Shop")).toBe("Paused");
    expect(await tag("Closed Shop")).toBe("Cancelled");
    expect(await tag("Paying Shop")).toBeNull();
    expect(await tag("Trial Shop")).toBeNull();
    // The debt chip is still there beside the tag.
    expect(within(await rowOf("Hold Shop")).getByText("Owes 2,000 since 28 Nov")).toBeTruthy();
  });

  it("says when renewal is off, since money alone does not open the shop", async () => {
    shops = [{ ...SHOP, renewal_off: true }];
    drawTab();
    expect(within(await rowOf("Kut Perfumes")).getByText("Renewal off")).toBeTruthy();
  });

  it("says no shop needs money when none does", async () => {
    shops = [];
    drawTab();
    expect(await screen.findByText("No shop needs money right now.")).toBeTruthy();
  });

  it("says it could not load the list, with a way to try again", async () => {
    send.mockImplementation(() => Promise.resolve(json({ error: "Failed" }, 500)));
    render(
      createElement(
        QueryClientProvider,
        { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) },
        createElement(NeedsMoneyTab),
      ),
    );
    expect(await screen.findByText(/Could not load the shops that need money/)).toBeTruthy();
  });
});

describe("a reminder from a row", () => {
  const openReminder = async (name = "Kut Perfumes") => {
    drawTab();
    fireEvent.click(within(await rowOf(name)).getByRole("button", { name: "Reminder" }));
    return screen.getByTestId("money-reminder");
  };

  it("fills the Iraqi Arabic message for the shop's main reason, with its own figures, and opens WhatsApp on its number", async () => {
    answers["/api/money-desk/reminder"] = () => json({ ok: true });
    const panel = await openReminder();
    const box = within(panel).getByLabelText("Message to the shop") as HTMLTextAreaElement;
    expect(box.value).toBe(
      "هلا، متجرك واكف لأن اشتراك الشهر ما انخصم. اشحن 12,450 د.ع حتى يرجع يشتغل. تكدر تشحن من الإعدادات ← الباقة والمحفظة، أو دزلنا صورة وصل التحويل ونضيفه خلال دقايق.",
    );
    expect(box.getAttribute("dir")).toBe("rtl");
    expect(box.getAttribute("lang")).toBe("ar");

    fireEvent.change(box, { target: { value: "هلا، تكدر تشحن اليوم؟" } });
    const link = within(panel).getByRole("link", { name: "Open WhatsApp" });
    expect(link.getAttribute("href")).toBe(`https://wa.me/9647701234567?text=${encodeURIComponent("هلا، تكدر تشحن اليوم؟")}`);
    expect(link.getAttribute("rel")).toContain("noopener");
    const before = reads();
    link.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(link);
    await waitFor(() => expect(posts("/api/money-desk/reminder")).toHaveLength(1));
    const [sent] = posts("/api/money-desk/reminder");
    expect(sent).toMatchObject({ tenant_id: KUT, reason: "locked" });
    expect(sent.request_id).toMatch(/^[0-9a-f-]{36}$/);
    expect(await within(panel).findByText("Noted on the shop's timeline.")).toBeTruthy();
    // The row reads again, so its last reminder is the one just sent.
    await waitFor(() => expect(reads()).toBeGreaterThan(before));
  });

  it("offers the shop's other reasons, each with its own message", async () => {
    const panel = await openReminder();
    fireEvent.click(within(panel).getByRole("button", { name: "In debt" }));
    expect((within(panel).getByLabelText("Message to the shop") as HTMLTextAreaElement).value).toContain("بالسالب 3,450 د.ع");
  });

  it("sends the same press id again after a failed note, and says WhatsApp still opened", async () => {
    answers["/api/money-desk/reminder"] = () => json({ error: "Failed to note the reminder" }, 500);
    const panel = await openReminder();
    const link = within(panel).getByRole("link", { name: "Open WhatsApp" });
    link.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(link);
    expect(await within(panel).findByText(/^WhatsApp opened\. The reminder may not be on the shop's timeline: /)).toBeTruthy();
    fireEvent.click(link);
    await waitFor(() => expect(posts("/api/money-desk/reminder")).toHaveLength(2));
    const [first, second] = posts("/api/money-desk/reminder");
    expect(second.request_id).toBe(first.request_id);
  });

  it("says there is no owner phone on file, with no link", async () => {
    const panel = await openReminder("Najaf Gifts");
    expect(within(panel).getByText("No owner phone on file")).toBeTruthy();
    expect(within(panel).queryByRole("link")).toBeNull();
  });
});

describe("Add money by hand", () => {
  it("sends staff to Receipts first while the shop has a receipt waiting, so one transfer is not added twice", async () => {
    auth.role = "super_admin";
    drawTab();
    fireEvent.click(within(await rowOf("Kut Perfumes")).getByRole("button", { name: "Add money" }));
    const warning = screen.getByTestId("needs-money-receipt-waiting");
    expect(warning.textContent).toContain("9,000 IQD from this shop is waiting on Receipts.");
    expect(within(warning).getByRole("link", { name: "Open Receipts" }).getAttribute("href")).toBe("/payments");
    expect(screen.queryByRole("button", { name: /^Add [\d,]+ IQD$/ })).toBeNull();
    fireEvent.click(within(warning).getByRole("button", { name: "Add other money" }));
    expect(screen.getByTestId("needs-money-receipt-still-waiting").textContent).toContain("9,000 IQD");
    expect(screen.getByText("Wallet now \u200E-3,450 IQD")).toBeTruthy();
    cleanup();
    // A shop with nothing waiting opens the form at once.
    shops = [{ ...SHOP, pending_receipt_iqd: null }];
    drawTab();
    fireEvent.click(within(await rowOf("Kut Perfumes")).getByRole("button", { name: "Add money" }));
    expect(screen.queryByTestId("needs-money-receipt-waiting")).toBeNull();
    expect(screen.getByText("Wallet now \u200E-3,450 IQD")).toBeTruthy();
  });

  it("is for super admins only", async () => {
    drawTab();
    await rowOf("Kut Perfumes");
    expect(screen.queryByRole("button", { name: "Add money" })).toBeNull();
    cleanup();
    auth.role = "super_admin";
    drawTab();
    expect(within(await rowOf("Kut Perfumes")).getByRole("button", { name: "Add money" })).toBeTruthy();
  });

  it("opens the shop page's Add money form for that shop, and reads the list again once the money is in", async () => {
    auth.role = "super_admin";
    answers["/api/billing/topup"] = () => json({ ok: true });
    drawTab();
    fireEvent.click(within(await rowOf("Kut Perfumes")).getByRole("button", { name: "Add money" }));
    // Kut has 9,000 waiting on Receipts: staff are sent there first, and open the form on purpose.
    fireEvent.click(screen.getByRole("button", { name: "Add other money" }));
    expect(screen.getByText("Wallet now \u200E-3,450 IQD")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "10,000" }));
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Cash at the office" } });
    const before = reads();
    fireEvent.click(screen.getByRole("button", { name: "Add 10,000 IQD" }));
    await waitFor(() => expect(posts("/api/billing/topup")).toHaveLength(1));
    expect(posts("/api/billing/topup")[0]).toMatchObject({ tenant_id: KUT, amount: 10000, description: "Cash at the office" });
    await waitFor(() => expect(screen.queryByText("Wallet now \u200E-3,450 IQD")).toBeNull());
    await waitFor(() => expect(reads()).toBeGreaterThan(before));
  });
});
