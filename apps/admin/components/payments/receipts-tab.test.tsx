// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

/*
 * The Receipts tab of the money desk (Ali's yes 29 Nov, q1-q5): who is
 * checking each receipt, how long it has waited, the team's notes, the
 * transfer number with its repeats, and "Ask the shop" on WhatsApp.
 */

const ME = "11111111-1111-4111-8111-111111111111";
const OMAR = "22222222-2222-4222-8222-222222222222";
const OTHER_SHOP = "55555555-5555-4555-8555-555555555555";

const send = vi.hoisted(() => vi.fn());
vi.mock("@/lib/admin-fetch", () => ({ adminFetch: send }));
const auth = vi.hoisted(() => ({ role: "support_staff" as "support_staff" | "super_admin" | null }));
vi.mock("@/hooks/use-admin-auth", () => ({
  useAdminAuth: () => ({ role: auth.role, user: { id: "11111111-1111-4111-8111-111111111111" } }),
}));

const { ReceiptsTab } = await import("./receipts-tab");
const { ReceiptWaitChip } = await import("./receipt-wait-chip");

const ROW = {
  id: "7a1c2d3e-0000-4000-8000-000000000001",
  tenant_id: "6d4e6d9b-eaf5-42f9-abd1-a8afee593d9d",
  display_id: 100095,
  business_name: "Kut Perfumes",
  tenant_status: "active",
  amount_iqd: 9000,
  method: "qi_card",
  created_at: "2026-11-29T07:00:00Z",
  balance_iqd: 3000,
  billing: { locked: false, reason: null, plan: "starter", price_iqd: 9000, renewal_off: false },
  same_file: [],
  same_amount_recent: 0,
  receipt_url: null,
  receipt_kind: "image",
  contact_phone: "0770 123 4567",
  claimed_by: null as string | null,
  claimed_name: null as string | null,
  claimed_at: null as string | null,
  transfer_no: null as string | null,
  transfer_no_repeats: [] as unknown[],
  notes: [] as unknown[],
};

/** What the queue read answers; a test changes it as the server would. */
let queue: (typeof ROW)[];
/** What was read off the receipts; off, as it is until Ali turns it on. */
let reads: { mode: string; has_key: boolean; reads: unknown[] };
/** The answer to each step's POST, by the step's last path part. */
let answers: Record<string, () => Response>;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const posts = (step: string) =>
  send.mock.calls
    .filter(([url, init]) => init?.method === "POST" && String(url).endsWith(`/${step}`))
    .map(([, init]) => JSON.parse(String(init?.body)));

beforeEach(() => {
  queue = [{ ...ROW }];
  answers = {};
  reads = { mode: "off", has_key: true, reads: [] };
  send.mockImplementation((url: string, init?: RequestInit) => {
    if (init?.method === "POST") {
      const step = url.split("/").pop() ?? "";
      const answer = answers[step];
      return Promise.resolve(answer ? answer() : json({ error: "not in this test" }, 500));
    }
    if (url === "/api/receipt-reads") return Promise.resolve(json(reads));
    return Promise.resolve(json({ requests: queue }));
  });
});

afterEach(() => {
  cleanup();
  send.mockReset();
  auth.role = "support_staff";
  vi.useRealTimers();
});

const drawTab = () => render(createElement(QueryClientProvider, { client: new QueryClient() }, createElement(ReceiptsTab)));

describe("the wait on a receipt", () => {
  const at = (baghdad: string) => Date.parse(`${baghdad}+03:00`);
  const chip = (now: number) => {
    render(createElement(ReceiptWaitChip, { createdAt: "2026-11-29T07:00:00Z", now }));
    return screen.getByTestId("receipt-wait");
  };

  it("counts support-hour minutes: calm, amber at 5, red at 15", () => {
    expect(chip(at("2026-11-29T10:03:00")).textContent).toBe("Waiting 3 min");
    expect(screen.getByTestId("receipt-wait").className).toContain("bg-foreground/5");
    cleanup();
    expect(chip(at("2026-11-29T10:05:00")).className).toContain("ink-amber");
    cleanup();
    const late = chip(at("2026-11-29T10:18:00"));
    expect(late.textContent).toBe("Waiting 18 min");
    expect(late.className).toContain("ink-red");
  });

  it("starts a night receipt's clock at 9 AM", () => {
    render(createElement(ReceiptWaitChip, { createdAt: "2026-11-28T23:00:00Z", now: at("2026-11-29T09:02:00") }));
    expect(screen.getByTestId("receipt-wait").textContent).toBe("Waiting 2 min");
  });

  it("moves on with the page's live tick, without a new read", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(at("2026-11-29T10:04:40"));
    drawTab();
    expect((await screen.findByTestId("receipt-wait")).textContent).toBe("Waiting 4 min");
    const reads = send.mock.calls.length;
    // The tick is every 30 seconds; the list itself is read again only each minute.
    await act(async () => {
      vi.advanceTimersByTime(30_000);
    });
    expect(screen.getByTestId("receipt-wait").textContent).toBe("Waiting 5 min");
    expect(screen.getByTestId("receipt-wait").className).toContain("ink-amber");
    expect(send.mock.calls.length).toBe(reads);
  });
});

describe("who is checking a receipt", () => {
  it("claims it with I'll check it, and then says it is yours", async () => {
    answers.claim = () => {
      queue = [{ ...ROW, claimed_by: ME, claimed_name: "Sara", claimed_at: "2026-11-29T07:05:00Z" }];
      return json({ ok: true, claimed_by: ME, claimed_name: "Sara", claimed_at: "2026-11-29T07:05:00Z" });
    };
    drawTab();
    fireEvent.click(await screen.findByRole("button", { name: "I'll check it" }));
    expect(await screen.findByText(/You are checking this/)).toBeTruthy();
    expect(posts("claim")).toEqual([{ take_over: false, request_id: expect.stringMatching(/^[0-9a-f-]{36}$/) }]);
  });

  it("names the colleague checking it, and takes it over in one confirmed step", async () => {
    queue = [{ ...ROW, claimed_by: OMAR, claimed_name: "Omar", claimed_at: "2026-11-29T07:01:00Z" }];
    answers.claim = () => {
      queue = [{ ...ROW, claimed_by: ME, claimed_name: "Sara", claimed_at: "2026-11-29T07:06:00Z" }];
      return json({ ok: true, claimed_by: ME, claimed_name: "Sara", claimed_at: "2026-11-29T07:06:00Z" });
    };
    drawTab();
    expect(await screen.findByText(/Omar/)).toBeTruthy();
    expect(screen.getByTestId("receipt-claim").textContent).toContain("Omar is checking");
    expect(screen.queryByRole("button", { name: "I'll check it" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Take over" }));
    expect(screen.getByTestId("receipt-claim").textContent).toContain("Take over from Omar?");
    expect(posts("claim")).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Yes, take over" }));
    expect(await screen.findByText(/You are checking this/)).toBeTruthy();
    expect(posts("claim")).toEqual([{ take_over: true, request_id: expect.stringMatching(/^[0-9a-f-]{36}$/) }]);
  });

  it("says who took it first when a colleague was quicker, and reads the list again", async () => {
    answers.claim = () => {
      queue = [{ ...ROW, claimed_by: OMAR, claimed_name: "Omar", claimed_at: "2026-11-29T07:04:00Z" }];
      return json({ error: "Omar is checking this receipt.", claimed_name: "Omar" }, 409);
    };
    drawTab();
    fireEvent.click(await screen.findByRole("button", { name: "I'll check it" }));
    expect(await screen.findByText("Omar is checking this receipt.")).toBeTruthy();
    await waitFor(() => expect(screen.getByRole("button", { name: "Take over" })).toBeTruthy());
  });
});

describe("team notes on a receipt", () => {
  it("lists each note with who wrote it, and adds one with the press's id", async () => {
    queue = [{ ...ROW, notes: [{ id: OTHER_SHOP, admin_name: "Omar", body: "Asked Qi to confirm", created_at: "2026-11-29T07:02:00Z" }] }];
    const added = { id: "66666666-6666-4666-8666-666666666666", admin_name: "Sara", body: "Qi confirmed it", created_at: "2026-11-29T07:09:00Z" };
    answers.notes = () => json({ note: added }, 201);
    drawTab();
    const notes = await screen.findByTestId("receipt-notes");
    expect(within(notes).getByText("Asked Qi to confirm")).toBeTruthy();
    expect(within(notes).getByText("Omar")).toBeTruthy();

    const box = within(notes).getByLabelText("Add a note for the team");
    expect(within(notes).getByRole("button", { name: "Add note" }).matches(":disabled")).toBe(true);
    fireEvent.change(box, { target: { value: "  Qi confirmed it " } });
    fireEvent.click(within(notes).getByRole("button", { name: "Add note" }));
    expect(await within(notes).findByText("Qi confirmed it")).toBeTruthy();
    expect((box as HTMLTextAreaElement).value).toBe("");
    const [sent] = posts("notes");
    expect(sent.body).toBe("Qi confirmed it");
    expect(sent.request_id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("keeps the note and says why when it is refused", async () => {
    answers.notes = () => json({ error: "A note is 1 to 500 characters" }, 400);
    drawTab();
    const notes = await screen.findByTestId("receipt-notes");
    fireEvent.change(within(notes).getByLabelText("Add a note for the team"), { target: { value: "Call back" } });
    fireEvent.click(within(notes).getByRole("button", { name: "Add note" }));
    expect(await within(notes).findByText("A note is 1 to 500 characters")).toBeTruthy();
    expect((within(notes).getByLabelText("Add a note for the team") as HTMLTextAreaElement).value).toBe("Call back");
  });
});

describe("the transfer number", () => {
  const repeat = {
    id: OTHER_SHOP,
    tenant_id: OTHER_SHOP,
    display_id: 100012,
    business_name: "Basra Shoes",
    amount_iqd: 9000,
    outcome: "approved",
    created_at: "2026-11-27T09:00:00Z",
    same_shop: false,
  };

  it("saves what staff typed and warns, louder, when another shop's receipt has the same number", async () => {
    answers["transfer-number"] = () => {
      queue = [{ ...ROW, transfer_no: "445566", transfer_no_repeats: [repeat] }];
      return json({ ok: true, transfer_no: "445566", repeats: [repeat] });
    };
    drawTab();
    const box = await screen.findByLabelText("Transfer no.");
    expect(screen.getByRole("button", { name: "Save" }).matches(":disabled")).toBe(true);
    fireEvent.change(box, { target: { value: "445 566" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    const warning = await screen.findByTestId("transfer-repeat");
    expect(warning.textContent).toBe("Same number on a receipt from another shop: Basra Shoes #100012, Fri 27 Nov, approved. Check before adding money.");
    expect(posts("transfer-number")).toEqual([{ transfer_no: "445 566" }]);
    expect((box as HTMLInputElement).value).toBe("445566");
  });

  it("says plainly when the same shop sent the number before", async () => {
    queue = [{ ...ROW, transfer_no: "445566", transfer_no_repeats: [{ ...repeat, same_shop: true, business_name: "Kut Perfumes", display_id: 100095, outcome: "rejected" }] }];
    drawTab();
    expect((await screen.findByTestId("transfer-repeat")).textContent).toBe(
      "Same number on another receipt: Kut Perfumes #100095, Fri 27 Nov, refused",
    );
  });

  it("gives the server's words for a number it refuses", async () => {
    answers["transfer-number"] = () => json({ error: "A transfer number is 4 to 40 letters and digits" }, 400);
    drawTab();
    fireEvent.change(await screen.findByLabelText("Transfer no."), { target: { value: "12" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("A transfer number is 4 to 40 letters and digits")).toBeTruthy();
  });
});

describe("a receipt already credited (MD-03, Ali's rule of 30 Nov)", () => {
  const credited = {
    id: OTHER_SHOP,
    tenant_id: OTHER_SHOP,
    display_id: 100012,
    business_name: "Basra Shoes",
    amount_iqd: 9000,
    outcome: "approved",
    created_at: "2026-11-27T09:00:00Z",
    same_shop: false,
  };
  const repeatedRow = () => ({ ...ROW, transfer_no: "445566", transfer_no_repeats: [credited] });
  const addButton = () => screen.getByTestId("payment-approve") as HTMLButtonElement;

  it("tells support the number was already credited, keeps Add shut, and leaves Refuse open", async () => {
    queue = [repeatedRow()];
    drawTab();
    const panel = await screen.findByTestId("payment-repeat");
    expect(panel.textContent).toContain("Same transfer number as a receipt already credited to Basra Shoes #100012");
    expect(panel.textContent).toContain("Only a super admin can add it. You can refuse it.");
    expect(addButton().disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Refuse" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("shows a refused or waiting receipt with the same number as only a warning: Add stays open", async () => {
    queue = [{ ...ROW, transfer_no: "445566", transfer_no_repeats: [{ ...credited, outcome: "rejected" }, { ...credited, id: OMAR, outcome: null }] }];
    drawTab();
    expect(await screen.findAllByTestId("transfer-repeat")).toHaveLength(2);
    expect(screen.queryByTestId("payment-repeat")).toBeNull();
    expect(addButton().disabled).toBe(false);
  });

  it("lets a super admin add it with a reason, and sends the reason with the amount", async () => {
    auth.role = "super_admin";
    queue = [repeatedRow()];
    answers[ROW.id] = () => json({ ok: true, outcome: "approved", credited: 9000, receipt_no: 12 });
    drawTab();
    expect((await screen.findByTestId("payment-repeat")).textContent).toContain("You can add it anyway, with a reason.");
    fireEvent.click(addButton());
    const yes = () => screen.getByRole("button", { name: "Yes, add it" }) as HTMLButtonElement;
    expect(yes().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "no" } });
    expect(yes().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "  Two transfers, one number  " } });
    expect(yes().disabled).toBe(false);
    fireEvent.click(yes());
    await waitFor(() => expect(posts(ROW.id)).toEqual([{ approve: true, amount: 9000, override_reason: "Two transfers, one number" }]));
  });

  it("asks for no reason when nothing repeats", async () => {
    auth.role = "super_admin";
    answers[ROW.id] = () => json({ ok: true });
    drawTab();
    fireEvent.click(await screen.findByTestId("payment-approve"));
    expect(screen.queryByLabelText("Reason")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Yes, add it" }));
    await waitFor(() => expect(posts(ROW.id)).toEqual([{ approve: true, amount: 9000 }]));
  });

  it("shows what the database found when the list did not: the receipt's file was credited under a made-up hash", async () => {
    const found = {
      id: OTHER_SHOP,
      display_id: 100012,
      business_name: "Basra Shoes",
      amount_iqd: 9000,
      credited_iqd: 9000,
      decided_at: "2026-11-29T09:00:00Z",
      same_shop: false,
      same_transfer_no: false,
      same_file: true,
    };
    answers[ROW.id] = () => json({ error: "This receipt was already credited.", code: "repeat_receipt", repeats: [found], can_override: false }, 422);
    drawTab();
    fireEvent.click(await screen.findByTestId("payment-approve"));
    fireEvent.click(screen.getByRole("button", { name: "Yes, add it" }));
    const panel = await screen.findByTestId("payment-repeat");
    expect(panel.textContent).toContain("Same file as a receipt already credited to Basra Shoes #100012");
    expect(panel.textContent).toContain("Only a super admin can add it");
    // Back on the decision, where the money was not added.
    expect(screen.queryByTestId("payment-confirm")).toBeNull();
    expect(addButton().disabled).toBe(true);
  });
});

describe("Ask the shop", () => {
  const open = async () => {
    drawTab();
    return screen.findByTestId("receipt-ask-shop");
  };

  it("fills the ready Iraqi Arabic message, lets staff edit it, and opens WhatsApp on the owner's number", async () => {
    answers.question = () => json({ ok: true });
    const ask = await open();
    fireEvent.click(within(ask).getByRole("button", { name: "Unclear photo" }));
    const box = within(ask).getByLabelText("Message to the shop") as HTMLTextAreaElement;
    expect(box.value).toBe("هلا، وياك فيرمي. وصلنا وصل التحويل بمبلغ 9,000 د.ع، بس الصورة مو واضحة. تكدر تدزلنا صورة أوضح حتى نضيف الرصيد بسرعة؟");
    expect(box.getAttribute("dir")).toBe("rtl");
    expect(box.getAttribute("lang")).toBe("ar");

    fireEvent.change(box, { target: { value: "هلا، الصورة مو واضحة" } });
    const link = within(ask).getByRole("link", { name: "Open WhatsApp" });
    expect(link.getAttribute("href")).toBe(`https://wa.me/9647701234567?text=${encodeURIComponent("هلا، الصورة مو واضحة")}`);
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toContain("noopener");
    link.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(link);
    await waitFor(() => expect(posts("question")).toEqual([{ topic: "unclear_photo", request_id: expect.stringMatching(/^[0-9a-f-]{36}$/) }]));
  });

  it("offers the three topics, each with its own message", async () => {
    const ask = await open();
    fireEvent.click(within(ask).getByRole("button", { name: "Wrong amount" }));
    expect((within(ask).getByLabelText("Message to the shop") as HTMLTextAreaElement).value).toContain("المبلغ اللي وصل لحسابنا مو نفسه");
    fireEvent.click(within(ask).getByRole("button", { name: "Transfer not found" }));
    expect((within(ask).getByLabelText("Message to the shop") as HTMLTextAreaElement).value).toContain("ما لكينا التحويل");
  });

  it("says so, without stopping the message, when the question is not noted", async () => {
    answers.question = () => json({ error: "Failed to note the question" }, 500);
    const ask = await open();
    fireEvent.click(within(ask).getByRole("button", { name: "Wrong amount" }));
    const link = within(ask).getByRole("link", { name: "Open WhatsApp" });
    link.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(link);
    expect(await within(ask).findByText(/^WhatsApp opened\. The question may not be on the shop's timeline: /)).toBeTruthy();
    expect(within(ask).getByRole("link", { name: "Open WhatsApp" })).toBeTruthy();
    // A press again after the failed note sends the same press id: the route writes one row for it.
    fireEvent.click(link);
    await waitFor(() => expect(posts("question")).toHaveLength(2));
    const [first, second] = posts("question");
    expect(second.request_id).toBe(first.request_id);
  });

  it.each([null, "07701", "+44 20 7946 0958"])("says there is no owner phone on file for %s", async (phone) => {
    queue = [{ ...ROW, contact_phone: phone as string }];
    const ask = await open();
    expect(within(ask).getByText("No owner phone on file")).toBeTruthy();
    expect(within(ask).queryByRole("button", { name: "Wrong amount" })).toBeNull();
  });
});

describe("a login that cannot check receipts", () => {
  it("sees who is checking and the notes, with no buttons to change them", async () => {
    auth.role = null;
    queue = [{ ...ROW, claimed_by: OMAR, claimed_name: "Omar", notes: [{ id: OTHER_SHOP, admin_name: "Omar", body: "Asked Qi", created_at: "2026-11-29T07:02:00Z" }] }];
    drawTab();
    expect(await screen.findByText("Asked Qi")).toBeTruthy();
    expect(screen.getByTestId("receipt-claim").textContent).toContain("Omar is checking");
    expect(screen.queryByRole("button", { name: "Take over" })).toBeNull();
    expect(screen.queryByLabelText("Add a note for the team")).toBeNull();
    expect(screen.queryByTestId("receipt-ask-shop")).toBeNull();
    expect(screen.getByText("Your login can see receipts but not decide them.")).toBeTruthy();
  });
});

describe("a receipt that reads itself (admin app round 2)", () => {
  const READ = {
    id: ROW.id,
    tenant_id: ROW.tenant_id,
    display_id: 100095,
    business_name: "Kut Perfumes",
    method: "qi_card",
    asked_iqd: 9000,
    sent_at: ROW.created_at,
    state: "read",
    app: "qi_card",
    amount_iqd: 900,
    transfer_no: "TX000001",
    paid_on: "2026-11-29",
    to_account: "6330 **** 9012",
    doubt: "المبلغ بخط ثاني",
    checks: { amount: false, number: true, day: true, account: true, real: false },
    credited_at: null as string | null,
    receipt_url: null,
    receipt_kind: "image",
  };

  it("shows what was read beside the photo, and which checks failed", async () => {
    reads = { mode: "read", has_key: true, reads: [READ] };
    drawTab();
    const box = await screen.findByTestId("receipt-read");
    expect(box.textContent).toContain("900 IQD");
    expect(box.textContent).toContain("Another amount");
    expect(box.textContent).toContain("To our account");
    expect(box.textContent).toContain(READ.doubt);
    expect(screen.queryByTestId("second-look")).toBeNull();
  });

  it("takes money back only with a reason the shop can read", async () => {
    queue = [];
    reads = { mode: "credit", has_key: true, reads: [{ ...READ, credited_at: "2026-11-29T07:02:00Z" }] };
    answers = { [ROW.id]: () => json({ success: true }) };
    drawTab();
    fireEvent.click(await screen.findByRole("button", { name: "Something is wrong" }));
    const take = screen.getByRole("button", { name: "Take back 9,000 IQD" }) as HTMLButtonElement;
    expect(take.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "The money never arrived" } });
    fireEvent.click(take);
    await waitFor(() => expect(posts(ROW.id)).toEqual([{ ok: false, reason: "The money never arrived" }]));
  });

  it("gives the switch to super admins only, and none without a key", async () => {
    drawTab();
    await screen.findByTestId("payments-list");
    expect(screen.queryByTestId("receipt-reader-switch")).toBeNull();
    cleanup();
    auth.role = "super_admin";
    reads = { mode: "off", has_key: false, reads: [] };
    drawTab();
    const box = await screen.findByTestId("receipt-reader-switch");
    expect(box.textContent).toContain("Needs the Claude key first");
    expect(within(box).queryAllByRole("button")).toHaveLength(0);
  });

  it("says so when the receipts added by themselves could not be read", async () => {
    reads = { mode: "nonsense", has_key: true, reads: [] };
    render(createElement(QueryClientProvider, { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) }, createElement(ReceiptsTab)));
    expect(await screen.findByText(/the receipts added by themselves/)).toBeTruthy();
  });
});
