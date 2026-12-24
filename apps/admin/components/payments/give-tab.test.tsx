// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

/*
 * Give on the money desk (Ali's yes 29 Nov, g3, g4, k4): find a shop by its
 * number, give it free days through the shop page's own routes with today's
 * permissions, see what they are worth and what the shop will read, and the
 * gifts so far. No credit or discount controls.
 */

const send = vi.hoisted(() => vi.fn());
vi.mock("@/lib/admin-fetch", () => ({ adminFetch: send }));
const auth = vi.hoisted(() => ({ role: "support_staff" as "support_staff" | "super_admin" | null }));
vi.mock("@/hooks/use-admin-auth", () => ({ useAdminAuth: () => ({ role: auth.role, user: null }) }));

const { GiveTab } = await import("./give-tab");

const KUT = "6d4e6d9b-eaf5-42f9-abd1-a8afee593d9d";
const NOW = new Date("2026-11-29T10:00:00Z");

const GIFT = {
  id: "g1",
  kind: "trial_days",
  days: 3,
  worth_iqd: 900,
  until: "2026-11-29T05:00:00Z",
  created_at: "2026-11-25T09:00:00Z",
  reason: "Asked on the phone",
  by: "Noor",
};

const SHOP = {
  tenant_id: KUT,
  display_id: 100095,
  business_name: "Kut Perfumes",
  status: "trial",
  paused: false,
  plan: "starter",
  price_iqd: 9000,
  price_by_kind: { trial_days: 9000, month_days: 12000, free_unlock: 12000, paid_month: 9000 },
  is_demo: false,
  is_prospect: false,
  // Midnight on 30 Nov in Baghdad.
  trial_ends_at: "2026-11-29T21:00:00Z",
  sub_status: "trialing",
  current_period_end: "2026-11-29T21:00:00Z",
  auto_renew: true,
  balance_iqd: 0,
  lock_reason: null as string | null,
  gifts: [GIFT],
};

let shop: typeof SHOP | null;
let answers: Record<string, () => Response>;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const posts = (path: string) =>
  send.mock.calls
    .filter(([url, init]) => init?.method === "POST" && String(url) === path)
    .map(([, init]) => JSON.parse(String(init?.body)));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  shop = { ...SHOP };
  answers = {};
  send.mockImplementation((url: string, init?: RequestInit) => {
    if (init?.method === "POST") {
      const answer = answers[url];
      return Promise.resolve(answer ? answer() : json({ error: "not in this test" }, 500));
    }
    const number = new URL(String(url), "http://admin.test").searchParams.get("number");
    return Promise.resolve(
      json({
        shop: number === "100095" ? shop : null,
        searched: number === null ? null : Number(number),
        recent: [{ ...GIFT, id: "g2", tenant_id: KUT, display_id: 100095, business_name: "Kut Perfumes" }],
      }),
    );
  });
});

afterEach(() => {
  cleanup();
  send.mockReset();
  auth.role = "support_staff";
  vi.useRealTimers();
});

const drawTab = () => render(createElement(QueryClientProvider, { client: new QueryClient() }, createElement(GiveTab)));
const find = async (typed = "100095") => {
  drawTab();
  await screen.findByTestId("gifts-latest");
  fireEvent.change(screen.getByLabelText("Shop number"), { target: { value: typed } });
  fireEvent.click(screen.getByRole("button", { name: "Find" }));
};

describe("finding a shop", () => {
  it("lists the latest gifts across shops before any search", async () => {
    drawTab();
    const latest = await screen.findByTestId("gifts-latest");
    expect(within(latest).getByText("Kut Perfumes")).toBeTruthy();
    expect(within(latest).getByText("3 free trial days")).toBeTruthy();
    expect(within(latest).getByText("900 IQD")).toBeTruthy();
    expect(within(latest).getByText("Noor")).toBeTruthy();
    expect(within(latest).getByText("Asked on the phone")).toBeTruthy();
  });

  it("shows the shop by its number: where it stands, its plan and price, wallet and trial end, and its gifts", async () => {
    await find("#100095");
    const card = await screen.findByTestId("give-shop");
    expect(within(card).getByText("On trial")).toBeTruthy();
    expect(card.textContent).toContain("Start plan, 9,000 IQD a month");
    expect(card.textContent).toContain("Trial ends Mon 30 Nov");
    expect(within(screen.getByTestId("gifts-shop")).getByText("3 free trial days")).toBeTruthy();
  });

  it("says no shop has a number it does not know", async () => {
    await find("999");
    expect((await screen.findByTestId("give-no-shop")).textContent).toBe("No shop has the number 999.");
  });

  it("says a number is digits only, before asking", async () => {
    await find("Kut");
    expect(screen.getByText("A shop number is digits only, like 100095.")).toBeTruthy();
  });
});

describe("free trial days", () => {
  // Only a super admin gives trial days (Ali, 16 Dec).
  beforeEach(() => {
    auth.role = "super_admin";
  });

  it("shows the trial days greyed for support staff, with Needs a super admin", async () => {
    auth.role = "support_staff";
    await find();
    const form = await screen.findByTestId("give-free-days");
    expect(within(form).getAllByText(/Needs a super admin/)).toHaveLength(1);
    expect(within(form).getByRole("button", { name: "Give 7 free days" }).matches(":disabled")).toBe(true);
  });

  it("shows the worth, the end and the line the shop reads, then gives them with a reason and the press's id", async () => {
    answers[`/api/merchants/${KUT}/extend-trial`] = () => json({ id: KUT, trial_ends_at: "2026-12-06T21:00:00Z", status: "trial", repeat: false });
    await find();
    const form = await screen.findByTestId("give-free-days");
    expect(within(form).getByText("Free trial days")).toBeTruthy();
    const preview = within(form).getByTestId("give-free-days-preview");
    expect(preview.textContent).toContain("Worth about 2,100 IQD: 7 days of a 9,000 IQD month.");
    expect(preview.textContent).toContain("Ends Mon 7 Dec");
    const line = within(preview).getByText("هدية من فيرمي: 7 أيام مجاناً بقيمة 2,100 د.ع، لغاية 7 كانون الأول");
    expect(line.className).toContain("name-dir");
    expect(line.getAttribute("lang")).toBe("ar");

    const give = within(form).getByRole("button", { name: "Give 7 free days" });
    expect(give.matches(":disabled")).toBe(true);
    fireEvent.change(within(form).getByLabelText("Reason"), { target: { value: "Courier strike in Kut" } });
    fireEvent.click(give);
    await waitFor(() => expect(posts(`/api/merchants/${KUT}/extend-trial`)).toHaveLength(1));
    const [sent] = posts(`/api/merchants/${KUT}/extend-trial`);
    expect(sent).toMatchObject({ days: 7, reason: "Courier strike in Kut" });
    expect(sent.request_id).toMatch(/^[0-9a-f-]{36}$/);
    expect(await within(form).findByText("Gave Kut Perfumes 7 free days.")).toBeTruthy();
  });

  it("counts the shop's words for 1 day, 2 days and 30 days", async () => {
    await find();
    const form = await screen.findByTestId("give-free-days");
    fireEvent.change(within(form).getByLabelText("Other number of days"), { target: { value: "1" } });
    expect(within(form).getByText(/^هدية من فيرمي: يوم واحد مجاناً/)).toBeTruthy();
    fireEvent.change(within(form).getByLabelText("Other number of days"), { target: { value: "2" } });
    expect(within(form).getByText(/^هدية من فيرمي: يومين مجاناً/)).toBeTruthy();
    fireEvent.click(within(form).getByRole("button", { name: "30 days" }));
    expect(within(form).getByText(/^هدية من فيرمي: 30 يوم مجاناً/)).toBeTruthy();
  });

  it("says a repeat was not given again", async () => {
    answers[`/api/merchants/${KUT}/extend-trial`] = () => json({ id: KUT, trial_ends_at: "2026-12-06T21:00:00Z", status: "trial", repeat: true });
    await find();
    const form = await screen.findByTestId("give-free-days");
    fireEvent.change(within(form).getByLabelText("Reason"), { target: { value: "Courier strike" } });
    fireEvent.click(within(form).getByRole("button", { name: "Give 7 free days" }));
    expect(await within(form).findByText("These 7 days were already given to Kut Perfumes, so they were not given again.")).toBeTruthy();
  });

  it("gives the server's words for a refusal, and sends the same id when pressed again", async () => {
    answers[`/api/merchants/${KUT}/extend-trial`] = () => json({ error: "This shop is no longer on trial. Reload the page to see it" }, 409);
    await find();
    const form = await screen.findByTestId("give-free-days");
    fireEvent.change(within(form).getByLabelText("Reason"), { target: { value: "Courier strike" } });
    fireEvent.click(within(form).getByRole("button", { name: "Give 7 free days" }));
    expect(await within(form).findByText(/no longer on trial/)).toBeTruthy();
    fireEvent.click(within(form).getByRole("button", { name: "Give 7 free days" }));
    await waitFor(() => expect(posts(`/api/merchants/${KUT}/extend-trial`)).toHaveLength(2));
    const [first, second] = posts(`/api/merchants/${KUT}/extend-trial`);
    expect(second.request_id).toBe(first.request_id);
  });
});

describe("free days for a paying shop", () => {
  it("unlocks a shop locked for its month, for a super admin, up to 90 days", async () => {
    auth.role = "super_admin";
    shop = { ...SHOP, status: "active", sub_status: "past_due", lock_reason: "unpaid" };
    answers[`/api/merchants/${KUT}/force-unlock`] = () => json({ id: KUT, status: "active", period_end: "2026-12-06T10:00:00Z", repeat: false });
    await find();
    const form = await screen.findByTestId("give-free-days");
    expect(within(form).getByText("Unlock free")).toBeTruthy();
    expect(within(form).getByTestId("give-free-days-preview").textContent).toContain("Worth about 2,800 IQD: 7 days of a 12,000 IQD month.");
    expect(within(form).getByTestId("give-free-days-preview").textContent).toContain("The shop opens now, with no charge.");
    fireEvent.change(within(form).getByLabelText("Other number of days"), { target: { value: "91" } });
    expect(within(form).getByText("From 1 to 90 days.")).toBeTruthy();
    fireEvent.click(within(form).getByRole("button", { name: "7 days" }));
    fireEvent.change(within(form).getByLabelText("Reason"), { target: { value: "Paid cash, receipt tomorrow" } });
    fireEvent.click(within(form).getByRole("button", { name: "Unlock free for 7 days" }));
    await waitFor(() => expect(posts(`/api/merchants/${KUT}/force-unlock`)).toHaveLength(1));
  });

  it("adds days to the month of a shop that is not locked, through extend-subscription", async () => {
    auth.role = "super_admin";
    shop = { ...SHOP, status: "active", sub_status: "active" };
    answers[`/api/merchants/${KUT}/extend-subscription`] = () => json({ tenant_id: KUT, current_period_end: "2026-12-06T21:00:00Z", status: "active", repeat: false });
    await find();
    const form = await screen.findByTestId("give-free-days");
    expect(within(form).getByText("Free days this month")).toBeTruthy();
    fireEvent.change(within(form).getByLabelText("Reason"), { target: { value: "Our outage on Friday" } });
    fireEvent.click(within(form).getByRole("button", { name: "Give 7 free days" }));
    await waitFor(() => expect(posts(`/api/merchants/${KUT}/extend-subscription`)).toHaveLength(1));
  });

  it("shows the form greyed for support staff, with Needs a super admin", async () => {
    shop = { ...SHOP, status: "active", sub_status: "active" };
    await find();
    const form = await screen.findByTestId("give-free-days");
    expect(within(form).getAllByText(/Needs a super admin/)).toHaveLength(1);
    expect(within(form).getByRole("button", { name: "Give 7 free days" }).matches(":disabled")).toBe(true);
    expect((within(form).getByLabelText("Reason") as HTMLInputElement).matches(":disabled")).toBe(true);
  });

  it("says why a paused shop takes none, with no form", async () => {
    auth.role = "super_admin";
    shop = { ...SHOP, status: "active", sub_status: "active", paused: true };
    await find();
    expect((await screen.findByTestId("give-why-not")).textContent).toBe("This shop is paused. Lift the pause first.");
    expect(screen.queryByTestId("give-free-days")).toBeNull();
  });
});

describe("only free days", () => {
  it("offers no credit, discount or promo control", async () => {
    auth.role = "super_admin";
    await find();
    await screen.findByTestId("give-free-days");
    expect(screen.queryByText(/credit|discount|promo|bonus/i)).toBeNull();
  });
});
