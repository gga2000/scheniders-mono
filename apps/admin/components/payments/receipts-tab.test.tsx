// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

/*
 * The Receipts tab of the money desk (Ali's yes 29 Nov, q1-q5): who is
 * checking each receipt, how long it has waited, the team's notes, the
 * transfer number with its repeats, and a message to the shop on WhatsApp.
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

const toasts = vi.hoisted(() => ({ success: vi.fn(), info: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast: toasts }));

const { ReceiptsTab } = await import("./receipts-tab");
const { REPEAT_REFUSAL_AR } = await import("@/lib/topup-queue");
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
  receipt_url: null as string | null,
  receipt_kind: "image",
  asked: null as { topic: string; at: string } | null,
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
/** Today's money; null while a test does not ask about it. */
let day: Record<string, unknown> | null = null;
/** What was read off the receipts; off, as it is until Ali turns it on. */
let reads: { mode: string; by: string | null; full: boolean; has_key: boolean; reads: unknown[] };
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
  reads = { mode: "off", by: null, full: false, has_key: true, reads: [] };
  send.mockImplementation((url: string, init?: RequestInit) => {
    if (init?.method === "POST") {
      const step = url.split("/").pop() ?? "";
      const answer = answers[step];
      return Promise.resolve(answer ? answer() : json({ error: "not in this test" }, 500));
    }
    if (day && url.includes("/money-desk/today")) return Promise.resolve(json(day));
    if (url === "/api/receipt-reads") return Promise.resolve(json(reads));
    return Promise.resolve(json({ requests: queue }));
  });
});

afterEach(() => {
  cleanup();
  send.mockReset();
  for (const toast of Object.values(toasts)) toast.mockReset();
  auth.role = "support_staff";
  day = null;
  vi.useRealTimers();
});

let client: QueryClient;
const drawTab = () => {
  client = new QueryClient();
  return render(createElement(QueryClientProvider, { client }, createElement(ReceiptsTab)));
};
/** The queue is read again, as it is every minute. */
const readAgain = () => client.invalidateQueries({ queryKey: ["admin", "wallet-topup-requests"] });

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
    expect((await screen.findByTestId("receipt-claim")).textContent).toContain("Omar is checking");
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
    const waiting = { ...repeat, outcome: null };
    answers["transfer-number"] = () => {
      queue = [{ ...ROW, transfer_no: "445566", transfer_no_repeats: [waiting] }];
      return json({ ok: true, transfer_no: "445566", repeats: [waiting] });
    };
    drawTab();
    const box = await screen.findByLabelText("Transfer no.");
    expect(screen.getByRole("button", { name: "Save" }).matches(":disabled")).toBe(true);
    fireEvent.change(box, { target: { value: "445 566" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    const warning = await screen.findByTestId("transfer-repeat");
    expect(warning.textContent).toBe("Same number on a receipt from another shop: Basra Shoes #100012, Fri 27 Nov, waiting. Check before adding money.");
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

describe("adding money with a number that was typed and not saved", () => {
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
  const saves = (repeats: unknown[]) => {
    answers["transfer-number"] = () => {
      queue = [{ ...ROW, transfer_no: "445566", transfer_no_repeats: repeats }];
      return json({ ok: true, transfer_no: "445566", repeats });
    };
  };
  const typeAndAdd = async (number: string) => {
    drawTab();
    fireEvent.change(await screen.findByLabelText("Transfer no."), { target: { value: number } });
    fireEvent.click(screen.getByTestId("payment-approve"));
  };

  it("saves the number first, and only then asks for the last yes", async () => {
    saves([]);
    answers[ROW.id] = () => json({ ok: true });
    const drawn = send.getMockImplementation();
    let saved: () => void = () => {};
    send.mockImplementation((url: string, init?: RequestInit) =>
      url.endsWith("/transfer-number") ? new Promise<Response>((done) => (saved = () => done(drawn?.(url, init)))) : drawn?.(url, init),
    );
    await typeAndAdd("445 566");
    // A second press while the number is on its way does nothing, and nothing is asked yet.
    await waitFor(() => expect((screen.getByTestId("payment-approve") as HTMLButtonElement).disabled).toBe(true));
    expect(screen.queryByTestId("payment-confirm")).toBeNull();
    await act(async () => saved());
    const confirm = within(await screen.findByTestId("payment-confirm"));
    expect(posts("transfer-number")).toEqual([{ transfer_no: "445 566" }]);
    expect(confirm.queryByTestId("payment-no-number")).toBeNull();
    expect(posts(ROW.id)).toEqual([]);
    fireEvent.click(confirm.getByRole("button", { name: "Yes, add it" }));
    await waitFor(() => expect(posts(ROW.id)).toEqual([{ approve: true, amount: 9000 }]));
    // Saved once: nothing was typed after it.
    expect(posts("transfer-number")).toHaveLength(1);
  });

  it("finds a transfer that was added before, and leaves support only Refuse", async () => {
    saves([credited]);
    await typeAndAdd("445566");
    expect((await screen.findByTestId("payment-repeat")).textContent).toContain("Same transfer number as the receipt from Basra Shoes #100012");
    expect(screen.queryByTestId("payment-confirm")).toBeNull();
    expect(screen.queryByTestId("payment-approve")).toBeNull();
    expect(screen.getByRole("button", { name: "Refuse the receipt" })).toBeTruthy();
  });

  it("closes the last question when the number turns out to be used before while it is open", async () => {
    drawTab();
    fireEvent.click(await screen.findByTestId("payment-approve"));
    expect(screen.getByRole("button", { name: "Yes, add it" })).toBeTruthy();
    // A colleague saved the number, or the reader did.
    queue = [{ ...ROW, transfer_no: "445566", transfer_no_repeats: [credited] }];
    await readAgain();
    expect(await screen.findByTestId("payment-repeat")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Yes, add it" })).toBeNull();
    expect(screen.getByRole("button", { name: "Refuse the receipt" })).toBeTruthy();
  });

  it("adds nothing when the number is refused, and goes back to its box", async () => {
    answers["transfer-number"] = () => json({ error: "A transfer number is 4 to 40 letters and digits" }, 400);
    await typeAndAdd("12");
    expect((await screen.findByRole("alert")).textContent).toBe("A transfer number is 4 to 40 letters and digits");
    const box = screen.getByLabelText("Transfer no.");
    expect(document.activeElement).toBe(box);
    expect(box.getAttribute("aria-invalid")).toBe("true");
    expect(screen.queryByTestId("payment-confirm")).toBeNull();
    expect((screen.getByTestId("payment-approve") as HTMLButtonElement).disabled).toBe(false);
  });

  it("says in the last question that no number was checked, and does not stop anyone", async () => {
    drawTab();
    fireEvent.click(await screen.findByTestId("payment-approve"));
    expect(screen.getByTestId("payment-no-number").textContent).toBe("No transfer number, so we cannot tell if this transfer was used before.");
    expect((screen.getByRole("button", { name: "Yes, add it" }) as HTMLButtonElement).disabled).toBe(false);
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

  it("tells support the number was already credited, and leaves only Refuse, with the shop's words ready", async () => {
    queue = [repeatedRow()];
    drawTab();
    const panel = await screen.findByTestId("payment-repeat");
    expect(panel.textContent).toContain("Same transfer number as the receipt from Basra Shoes #100012, sent Fri 27 Nov.");
    expect(panel.textContent).toContain("Only a super admin can add it again.");
    // Said once: the box, and no second warning under the number.
    expect(screen.queryByTestId("transfer-repeat")).toBeNull();
    expect(screen.queryByTestId("payment-approve")).toBeNull();
    expect(screen.queryByLabelText(/Amount that arrived/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Refuse the receipt" }));
    expect((screen.getByLabelText("Reason") as HTMLTextAreaElement).value).toBe(REPEAT_REFUSAL_AR);
    // The number stays open: a misread one can be put right, and Add comes back.
    expect(screen.getByLabelText("Transfer no.")).toBeTruthy();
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
    expect((await screen.findByTestId("payment-repeat")).textContent).toContain("Its money was added.");
    // The transfer IS in the app, as the one already added: only a second one is worth a yes.
    expect(screen.getByTestId("payment-question").textContent).toBe(
      "Open Qi Card. Is there a second transfer for the same amount, besides the one already added?",
    );
    expect(screen.getByRole("button", { name: "No, refuse it" })).toBeTruthy();
    expect(addButton().textContent).toBe("Yes, add it with a reason");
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
    expect(panel.textContent).toContain("Same file as the receipt from Basra Shoes #100012.");
    expect(panel.textContent).toContain("Only a super admin can add it again.");
    // Back on the decision, where the money was not added.
    expect(screen.queryByTestId("payment-confirm")).toBeNull();
    expect(screen.queryByTestId("payment-approve")).toBeNull();
    expect(screen.getByRole("button", { name: "Refuse the receipt" })).toBeTruthy();
  });
});

describe("a message to the shop", () => {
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
    doubt_about: null,
    checks: { amount: false, number: true, day: true, account: true, real: false },
    credited_at: null as string | null,
    receipt_url: null,
    receipt_kind: "image",
  };

  it("shows what was read beside the photo, and which checks failed", async () => {
    reads = { mode: "read", by: "Ali", full: false, has_key: true, reads: [READ] };
    drawTab();
    const box = await screen.findByTestId("receipt-read");
    expect(box.textContent).toContain("900 IQD");
    expect(box.textContent).toContain("Not what the shop wrote");
    expect(box.textContent).toContain("To our account");
    expect(box.textContent).toContain(READ.doubt);
    expect(screen.queryByTestId("second-look")).toBeNull();
  });

  it("tells a number it could not read from one used before", async () => {
    const checks = { ...READ.checks, amount: true, number: false, real: true };
    reads = { mode: "read", by: "Ali", full: false, has_key: true, reads: [{ ...READ, amount_iqd: 9000, transfer_no: null, doubt: null, checks }] };
    drawTab();
    const box = await screen.findByTestId("receipt-read");
    expect(box.textContent).toContain("1 of 5 in doubt");
    expect(box.textContent).toContain("Could not read it, look at the photo");
    expect(box.textContent).not.toContain("Used before");
  });

  const ADDED = { ...READ, doubt: null, credited_at: "2026-11-29T07:02:00Z" };

  it("takes money back only with a reason the shop can read", async () => {
    queue = [];
    reads = { mode: "credit", by: "Ali", full: false, has_key: true, reads: [ADDED] };
    answers = { [ROW.id]: () => json({ success: true }) };
    drawTab();
    fireEvent.click(await screen.findByRole("button", { name: "No, take it back" }));
    const take = screen.getByRole("button", { name: "Take back 9,000 IQD" }) as HTMLButtonElement;
    expect(take.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "The money never arrived" } });
    fireEvent.click(take);
    await waitFor(() => expect(posts(ROW.id)).toEqual([{ ok: false, reason: "The money never arrived" }]));
  });

  it("puts second looks under the shops that wait, and opens the next one with its buttons resting", async () => {
    const other = { ...ADDED, id: "7a1c2d3e-0000-4000-8000-00000000000b", business_name: "Basra Shoes" };
    const first = { ...ADDED, id: "7a1c2d3e-0000-4000-8000-00000000000a", business_name: "Najaf Gifts" };
    reads = { mode: "credit", by: "Ali", full: false, has_key: true, reads: [first, other] };
    answers = {
      [first.id]: () => {
        reads = { ...reads, reads: [other] };
        return json({ success: true });
      },
    };
    drawTab();
    const list = await screen.findByTestId("payments-list");
    await within(list).findByRole("button", { name: /Najaf Gifts/ });
    expect(within(list).getAllByRole("button").map((line) => line.textContent)).toEqual([
      expect.stringContaining("Kut Perfumes"),
      expect.stringContaining("Najaf Gifts"),
      expect.stringContaining("Basra Shoes"),
    ]);
    // The shop that waits is the one open; a second look waits until it is pressed.
    expect(screen.getByTestId("payment-row").closest("[hidden]")).toBeNull();
    expect(screen.queryByTestId("second-look")).toBeNull();

    fireEvent.click(within(list).getByRole("button", { name: /Najaf Gifts/ }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, the money arrived" }));
    await waitFor(() => expect(posts(first.id)).toEqual([{ ok: true }]));
    await waitFor(() => expect(screen.getByTestId("second-look").getAttribute("aria-label")).toBe("Basra Shoes"));
    const yes = () => screen.getByRole("button", { name: "Yes, the money arrived" }) as HTMLButtonElement;
    expect(yes().disabled).toBe(true);
    await waitFor(() => expect(yes().disabled).toBe(false), { timeout: 2000 });
  });

  it("turns a waiting receipt into a second look when it was added by itself meanwhile", async () => {
    reads = { mode: "credit", by: "Ali", full: false, has_key: true, reads: [{ ...ADDED, id: ROW.id }] };
    drawTab();
    expect(await screen.findByTestId("second-look")).toBeTruthy();
    expect(screen.queryByTestId("payment-approve")).toBeNull();
    expect(within(screen.getByTestId("payments-list")).getAllByRole("button")).toHaveLength(1);
  });

  it("says when so many wait that nothing more is added by itself", async () => {
    reads = { mode: "credit", by: "Ali", full: true, has_key: true, reads: [ADDED] };
    drawTab();
    expect((await screen.findByTestId("second-looks-full")).textContent).toContain("nothing more is added automatically");
  });

  it("gives the switch to super admins only, and none without a key", async () => {
    drawTab();
    await screen.findByTestId("payments-list");
    expect(screen.queryByTestId("receipt-reader-switch")).toBeNull();
    cleanup();
    auth.role = "super_admin";
    reads = { mode: "off", by: null, full: false, has_key: false, reads: [] };
    drawTab();
    const box = await screen.findByTestId("receipt-reader-switch");
    expect(box.textContent).toContain("Needs the Claude key first");
    expect(within(box).queryByRole("combobox")).toBeNull();
  });

  it("asks before money is added without a person, and says in whose name it is", async () => {
    auth.role = "super_admin";
    reads = { mode: "read", by: "Ali", full: false, has_key: true, reads: [] };
    drawTab();
    const box = await screen.findByTestId("receipt-reader-switch");
    const choice = () => within(box).getByRole("combobox") as HTMLSelectElement;
    const saves = () => send.mock.calls.filter(([, init]) => init?.method === "PUT").map(([, init]) => JSON.parse(String(init?.body)));

    fireEvent.change(choice(), { target: { value: "credit" } });
    expect(within(box).getByRole("alert").textContent).toContain("before a person looks, and in your name");
    expect(saves()).toEqual([]);
    fireEvent.click(within(box).getByRole("button", { name: "No" }));
    expect(choice().value).toBe("read");

    fireEvent.change(choice(), { target: { value: "credit" } });
    reads = { ...reads, mode: "credit" };
    fireEvent.click(within(box).getByRole("button", { name: "Yes, turn it on" }));
    await waitFor(() => expect(saves()).toEqual([{ mode: "credit" }]));
    await waitFor(() => expect(box.textContent).toContain("in Ali's name"));

    // Turning it down moves nothing, so nobody is asked.
    fireEvent.change(choice(), { target: { value: "off" } });
    await waitFor(() => expect(saves()).toEqual([{ mode: "credit" }, { mode: "off" }]));
  });

  it("says when the reader is on and this photo was not read", async () => {
    reads = { mode: "read", by: "Ali", full: false, has_key: true, reads: [] };
    drawTab();
    expect((await screen.findByTestId("receipt-not-read")).textContent).toContain("This photo was not read");
    cleanup();
    reads = { ...reads, mode: "off" };
    drawTab();
    await screen.findByTestId("payment-row");
    expect(screen.queryByTestId("receipt-not-read")).toBeNull();
  });

  it("waits for the photo before money is added, unless the number is typed by hand", async () => {
    queue = [{ ...ROW, created_at: new Date().toISOString() }];
    reads = { mode: "read", by: "Ali", full: false, has_key: true, reads: [] };
    drawTab();
    expect((await screen.findByTestId("receipt-not-read")).textContent).toContain("Type the transfer no. yourself.");
    const add = () => screen.getByTestId("payment-approve") as HTMLButtonElement;
    expect(add().textContent).toBe("Wait, or type the number");
    expect(add().disabled).toBe(true);
    // Refusing waits for nothing.
    expect((screen.getByRole("button", { name: "No, refuse it" }) as HTMLButtonElement).disabled).toBe(false);
    fireEvent.change(screen.getByLabelText("Transfer no."), { target: { value: "445566" } });
    expect(add().textContent).toBe("Yes, add 9,000 IQD");
    expect(add().disabled).toBe(false);
  });

  it("shows the number the reader saved at once, not a minute later, and opens its box only to change it", async () => {
    const saved = { ...ROW, transfer_no: READ.transfer_no };
    reads = { mode: "read", by: "Ali", full: false, has_key: true, reads: [READ] };
    const drawn = send.getMockImplementation();
    let queueReads = 0;
    send.mockImplementation((url: string, init?: RequestInit) => {
      if (url !== "/api/wallet-topup-requests") return drawn?.(url, init);
      queueReads += 1;
      return Promise.resolve(json({ requests: queueReads === 1 ? [ROW] : [saved] }));
    });
    drawTab();
    fireEvent.click(await screen.findByRole("button", { name: "Change" }));
    const box = screen.getByLabelText("Transfer no.") as HTMLInputElement;
    expect(box.value).toBe(READ.transfer_no);
    expect(document.activeElement).toBe(box);
    expect(screen.queryByRole("button", { name: "Change" })).toBeNull();
    expect(queueReads).toBe(2);
  });

  it("asks to look in the app itself, with the reader on or off: green checks are not money", async () => {
    reads = { mode: "read", by: "Ali", full: false, has_key: true, reads: [READ] };
    drawTab();
    await screen.findByTestId("receipt-read");
    expect(screen.getByTestId("payment-question").textContent).toBe("Open Qi Card. Is this transfer there, with the same amount?");
    cleanup();
    reads = { ...reads, mode: "off", reads: [] };
    drawTab();
    expect((await screen.findByTestId("payment-question")).textContent).toBe("Open Qi Card. Is this transfer there, with the same amount?");
  });

  it("keeps the warning about another receipt that waits when the number's box is folded away", async () => {
    const waiting = { id: OTHER_SHOP, tenant_id: OTHER_SHOP, display_id: 100012, business_name: "Basra Shoes", amount_iqd: 9000, outcome: null, created_at: "2026-11-27T09:00:00Z", same_shop: false };
    queue = [{ ...ROW, transfer_no: READ.transfer_no, transfer_no_repeats: [waiting] }];
    reads = { mode: "read", by: "Ali", full: false, has_key: true, reads: [READ] };
    drawTab();
    expect(await screen.findByRole("button", { name: "Change" })).toBeTruthy();
    expect(screen.queryByLabelText("Transfer no.")).toBeNull();
    expect(screen.getByTestId("transfer-repeat").textContent).toContain("Same number on a receipt from another shop: Basra Shoes #100012");
  });

  it("says so when the receipts added by themselves could not be read", async () => {
    reads = { mode: "nonsense", by: null, full: false, has_key: true, reads: [] };
    render(createElement(QueryClientProvider, { client: new QueryClient({ defaultOptions: { queries: { retry: false } } }) }, createElement(ReceiptsTab)));
    expect(await screen.findByText(/the receipts added automatically/)).toBeTruthy();
  });
});

describe("the open receipt beside the list", () => {
  const shopRow = (n: number, over: Partial<typeof ROW> = {}) => ({
    ...ROW,
    id: `7a1c2d3e-0000-4000-8000-00000000000${n}`,
    business_name: `Shop ${n}`,
    amount_iqd: n * 1000,
    ...over,
  });
  const line = (name: string) => within(screen.getByTestId("payments-list")).getByRole("button", { name: new RegExp(name) });
  /** The one receipt on screen; those opened before it are drawn hidden. */
  const openRow = () => {
    const shown = screen.getAllByTestId("payment-row").filter((row) => !row.closest("[hidden]"));
    expect(shown).toHaveLength(1);
    return within(shown[0]);
  };
  const openName = () => openRow().getAllByRole("link")[0].textContent;
  const addOpen = () => {
    fireEvent.click(openRow().getByTestId("payment-approve"));
    fireEvent.click(openRow().getByRole("button", { name: "Yes, add it" }));
  };
  const saves = (row: { id: string }) => {
    answers[row.id] = () => {
      queue = queue.filter((kept) => kept.id !== row.id);
      return json({ ok: true });
    };
  };

  beforeEach(() => {
    queue = [shopRow(1), shopRow(2), shopRow(3)];
  });

  it("opens the oldest one, and keeps it when a new read puts another first", async () => {
    drawTab();
    expect(await screen.findByTestId("payments-list")).toBeTruthy();
    expect(openName()).toBe("Shop 1");
    queue = [shopRow(9), ...queue];
    await readAgain();
    expect(await screen.findByRole("button", { name: /Shop 9/ })).toBeTruthy();
    expect(openName()).toBe("Shop 1");
  });

  it("puts a decided receipt, stamped, on top of today's pile and counts it", async () => {
    queue.forEach(saves);
    day = {
      day: "2026-12-25", today: "2026-12-25", total_iqd: 9000, by_source: [{ source: "qi_card", count: 4, iqd: 9000 }], qi_test_reversed_iqd: 0,
      by_staff: [], gifts: { count: 0, days: 0, worth_iqd: 0 }, refused_count: 2, above_receipt_iqd: 0, waiting_now: 3,
    };
    drawTab();
    expect((await screen.findByTestId("done-today")).textContent).toBe("6");
    expect(document.querySelector("[data-stamp]")).toBeNull();
    addOpen();
    await waitFor(() => expect(document.querySelector("[data-stamp]")?.textContent).toBe("Added"));
    expect(document.querySelector("[data-receipt-pile]")?.textContent).toContain("Shop 1");
    expect(screen.getByTestId("done-today").textContent).toContain("7");
  });

  it("opens the next one by itself after a decision, resting its buttons a moment, and says what was added", async () => {
    queue.forEach(saves);
    drawTab();
    await screen.findByTestId("payments-list");
    addOpen();
    await waitFor(() => expect(openName()).toBe("Shop 2"));
    expect(posts(shopRow(1).id)).toEqual([{ approve: true, amount: 1000 }]);
    expect(toasts.success).toHaveBeenCalledWith("Added 1,000 IQD to Shop 1");
    expect(within(screen.getByTestId("payments-list")).queryByRole("button", { name: /Shop 1/ })).toBeNull();
    const add = () => openRow().getByTestId("payment-approve") as HTMLButtonElement;
    expect(add().disabled).toBe(true);
    await waitFor(() => expect(add().disabled).toBe(false), { timeout: 2000 });
  });

  it("ends on the empty line after the last one", async () => {
    queue = [shopRow(1)];
    queue.forEach(saves);
    drawTab();
    await screen.findByTestId("payments-list");
    addOpen();
    expect(await screen.findByTestId("payments-empty")).toBeTruthy();
  });

  it("takes the second press of a double press as nothing, not as Yes", async () => {
    drawTab();
    await screen.findByTestId("payments-list");
    fireEvent.click(openRow().getByTestId("payment-approve"), { detail: 1 });
    fireEvent.click(openRow().getByRole("button", { name: "Yes, add it" }), { detail: 2 });
    expect(posts(shopRow(1).id)).toEqual([]);
    expect(openRow().getByRole("button", { name: "Yes, add it" })).toBeTruthy();
  });

  it("keeps a receipt a colleague decided on screen with nothing to add, until staff go on", async () => {
    drawTab();
    await screen.findByTestId("payments-list");
    fireEvent.change(openRow().getByLabelText("Add a note for the team"), { target: { value: "Qi says it came" } });
    queue = queue.slice(1);
    await readAgain();
    expect(await screen.findByTestId("receipt-gone")).toBeTruthy();
    expect(openName()).toBe("Shop 1");
    expect(openRow().queryByTestId("payment-approve")).toBeNull();
    expect((openRow().getByLabelText("Add a note for the team") as HTMLTextAreaElement).value).toBe("Qi says it came");
    fireEvent.click(openRow().getByRole("button", { name: "Go to the next one" }));
    expect(openName()).toBe("Shop 2");
    expect((openRow().getByLabelText("Add a note for the team") as HTMLTextAreaElement).value).toBe("");
  });

  it("keeps what was typed on each receipt to that receipt", async () => {
    drawTab();
    await screen.findByTestId("payments-list");
    fireEvent.change(openRow().getByLabelText("Amount that arrived"), { target: { value: "500000" } });
    fireEvent.click(line("Shop 2"));
    expect(openName()).toBe("Shop 2");
    expect((openRow().getByLabelText("Amount that arrived") as HTMLInputElement).value).toBe("2,000");
    fireEvent.click(line("Shop 1"));
    expect((openRow().getByLabelText("Amount that arrived") as HTMLInputElement).value).toBe("500,000");
  });

  it("leaves the receipt staff opened meanwhile alone when the answer lands, and says a failure from another one", async () => {
    let answer: (response: Response) => void = () => {};
    const drawn = send.getMockImplementation();
    send.mockImplementation((url: string, init?: RequestInit) =>
      init?.method === "POST" ? new Promise<Response>((done) => (answer = done)) : drawn?.(url, init),
    );
    drawTab();
    await screen.findByTestId("payments-list");
    addOpen();
    fireEvent.click(line("Shop 3"));
    await waitFor(() => expect(posts(shopRow(1).id)).toHaveLength(1));
    await act(async () => answer(json({ error: "The receipt file could not be read" }, 502)));
    await waitFor(() => expect(toasts.error).toHaveBeenCalledWith(expect.stringMatching(/^Shop 1: /)));
    expect(openName()).toBe("Shop 3");

    fireEvent.click(line("Shop 1"));
    fireEvent.click(openRow().getByRole("button", { name: "Yes, add it" }));
    fireEvent.click(line("Shop 3"));
    await waitFor(() => expect(posts(shopRow(1).id)).toHaveLength(2));
    queue = queue.slice(1);
    await act(async () => answer(json({ ok: true })));
    await waitFor(() => expect(toasts.success).toHaveBeenCalledWith("Added 1,000 IQD to Shop 1"));
    expect(openName()).toBe("Shop 3");
    expect(screen.getAllByTestId("payment-row")).toHaveLength(1);
  });

  it("marks a repeat, a locked shop, one already asked and who is checking it", async () => {
    queue = [
      shopRow(1, { claimed_by: OMAR, claimed_name: "Omar", asked: { topic: "not_found", at: "2026-11-29T07:03:00Z" }, billing: { ...ROW.billing, locked: true } }),
      shopRow(2),
    ];
    drawTab();
    await screen.findByTestId("payments-list");
    expect(line("Shop 1").textContent).toMatch(/Asked.*Shop locked.*Omar/);
    expect(line("Shop 2").textContent).not.toMatch(/Asked|locked|Omar/);
    expect(openRow().getByTestId("receipt-asked").textContent).toContain("Asked: Transfer not found");
  });
});

describe("the receipt's photo", () => {
  const withPhoto = (url: string) => [{ ...ROW, receipt_url: url }];

  it("keeps its picture across reads, takes the newest link when the kept one fails, and then says so", async () => {
    queue = withPhoto("https://s/r.png?token=1");
    drawTab();
    const photo = (await screen.findByAltText("Receipt from Kut Perfumes")) as HTMLImageElement;
    queue = withPhoto("https://s/r.png?token=2");
    await readAgain();
    await waitFor(() =>
      expect(screen.getByRole("link", { name: "Open in new tab" }).getAttribute("href")).toBe("https://s/r.png?token=2"),
    );
    expect(photo.getAttribute("src")).toBe("https://s/r.png?token=1");
    fireEvent.error(photo);
    expect(screen.getByAltText("Receipt from Kut Perfumes").getAttribute("src")).toBe("https://s/r.png?token=2");
    fireEvent.error(screen.getByAltText("Receipt from Kut Perfumes"));
    expect(screen.getByText("The photo did not open")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(screen.getByAltText("Receipt from Kut Perfumes")).toBeTruthy();
  });

  it("enlarges in place, and closer on a second press", async () => {
    queue = withPhoto("https://s/r.png?token=1");
    drawTab();
    fireEvent.click(await screen.findByRole("button", { name: "Enlarge the photo" }));
    const zoom = within(screen.getByRole("dialog"));
    fireEvent.click(zoom.getAllByRole("button", { name: "Closer" })[0]);
    expect(zoom.getAllByRole("button", { name: "Show all of it" })).toHaveLength(2);
  });

  it("offers a PDF to open, and says when there is no file", async () => {
    queue = [{ ...ROW, receipt_url: "https://s/r.pdf", receipt_kind: "pdf" }];
    drawTab();
    expect((await screen.findByRole("link", { name: "Open PDF" })).getAttribute("href")).toBe("https://s/r.pdf");
    cleanup();
    queue = [{ ...ROW }];
    drawTab();
    expect(await screen.findByText("No file")).toBeTruthy();
  });
});
