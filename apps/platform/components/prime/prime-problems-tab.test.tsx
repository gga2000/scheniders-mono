// @vitest-environment jsdom
// The problems tab: each problem parcel with what Prime said, the fixes at
// hand, and a "handled" mark with a note.

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { PrimeBoardData, PrimeBoardOrder } from "@/hooks/use-prime-board";
import type { PrimeShipmentView } from "@/lib/prime/chip-state";
import type { PrimeBoard } from "@/lib/prime/board";
import { translations } from "@/lib/i18n";

const t = (key: string, vars?: Record<string, string | number>) => {
    const template = translations.en[key] ?? key;
    return vars ? template.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`)) : template;
};

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t, language: "en" }), useTextDir: () => "ltr" }));
const mark = vi.hoisted(() => vi.fn().mockResolvedValue(true));
const closeDelivered = vi.hoisted(() => vi.fn().mockResolvedValue(null));
const warn = vi.hoisted(() => vi.fn().mockResolvedValue(null));
vi.mock("@/hooks/use-prime-shipments", () => ({ usePrimeProblemMark: () => mark, usePrimeFailedNoticeSend: () => warn, usePrimeCloseDelivered: () => closeDelivered }));
const whatsapp = vi.hoisted(() => vi.fn());
vi.mock("@/lib/open-whatsapp-chat", () => ({ openWhatsAppChat: whatsapp }));
const notice = vi.hoisted(() => ({ enabled: false, loaded: true, saving: false, setEnabled: vi.fn().mockResolvedValue(true) }));
vi.mock("@/hooks/use-prime-failed-notice", () => ({ usePrimeFailedNotice: () => notice }));
vi.mock("@/components/orders/card/prime-parcel-panel", () => ({ PrimeParcelPanel: () => <div data-testid="panel" /> }));

vi.mock("@/hooks/use-prime-tickets", () => ({ usePrimeTicketChat: () => ({ isPending: false, isError: false, data: { open: true, messages: [] } }) }));

const addressLink = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-prime-address", () => ({ usePrimeAddressLink: () => addressLink }));

import { PrimeProblemsTab } from "./prime-problems-tab";

const NOW = Date.parse("2026-11-04T20:00:00Z");

const view = (over: Partial<PrimeShipmentView>): PrimeShipmentView => ({
    caseId: 52402395,
    status: "ONWAY",
    stepCode: "ONWAY",
    stepName: "مندوب التوصيل",
    sentAt: "2026-11-04T08:00:00Z",
    receiptAmountIqd: 40_000,
    shipmentCharge: 6_000,
    checkedAt: "2026-11-04T19:55:00Z",
    statusChangedAt: "2026-11-04T12:00:00Z",
    pending: false,
    pushError: null,
    cancelledAt: null,
    cancelRefusedAt: null,
    resentAt: null,
    returnReason: null,
    postponeReason: null,
    postponedTo: null,
    problemCheckedAt: null,
    problemCheckedBy: null,
    problemNote: null,
    warnedAt: null,
    warnedBy: null,
    ...over,
});

const order = (id: string, name: string): PrimeBoardOrder => ({
    id,
    order_id: `126110300${id.slice(-1)}`,
    customer_name: name,
    city: "الكوت",
    phone: "07701234567",
    status: "in_transit",
    price: 40_000,
    delivery_fee: undefined,
    discount_amount: undefined,
    payment_status: "cod",
    address_details: undefined,
    is_return: false,
    is_replacement: false,
});

function data(): PrimeBoardData {
    const views = new Map<string, PrimeShipmentView>([
        ["o1", view({ stepCode: "RTN_WITHAGENT", stepName: "تعذر التوصيل", returnReason: "الزبون لا يرد" })],
        ["o2", view({ status: "POSTPONED", stepCode: "POSTPONED", stepName: "مؤجل" })],
        ["o3", view({ stepCode: "RTN_WITHAGENT", problemCheckedAt: "2026-11-04T13:00:00Z", problemCheckedBy: "Noor", problemNote: "Home tomorrow" })],
        ["o4", view({})],
    ]);
    const orders = new Map([
        ["o1", order("o1", "حيدر")],
        ["o2", order("o2", "معتز")],
        ["o3", order("o3", "مريم")],
        ["o4", order("o4", "سارة")],
    ]);
    return { board: {} as PrimeBoard, views, orders, cash: new Map(), paidBy: new Map(), readAt: NOW };
}

/** Opens a row's «…» menu, where every step other than the main button lives. */
const openMenu = (row: HTMLElement) => fireEvent.click(row.querySelector("[data-prime-more]") as HTMLElement);

afterEach(() => {
    cleanup();
    mark.mockClear();
    whatsapp.mockClear();
    warn.mockClear();
});

describe("PrimeProblemsTab", () => {
    it("lists the problem parcels with Prime's words, unhandled first", () => {
        render(<PrimeProblemsTab data={data()} onAskPrime={vi.fn()} />);
        const rows = document.querySelectorAll("[data-prime-problem]");
        expect([...rows].map((r) => r.getAttribute("data-prime-problem"))).toEqual(["o1", "o2", "o3"]);
        expect(rows[0].querySelector("[data-prime-reason]")?.textContent).toBe("الزبون لا يرد");
        // The name always shows, beside the number (round 1 fault: names squeezed out).
        expect(rows[0].querySelector("[data-prime-name]")?.textContent).toBe("حيدر");
        expect(within(rows[2] as HTMLElement).getByText(/Handled by Noor/).textContent).toContain("Home tomorrow");
        expect(screen.getByText("Your work now").parentElement?.textContent).toMatch(/^Your work now2/);
    });

    it("leaves a parcel coming back to «راجع إليك», so the count is the Orders page's «معالجة» queue", () => {
        const base = data();
        const d: PrimeBoardData = {
            ...base,
            views: new Map([...base.views, ["o5", view({ status: "RETURNED", stepCode: "RTN_INSTORE", stepName: "راجع" })]]),
            orders: new Map([...base.orders, ["o5", order("o5", "زينب")]]),
        };
        render(<PrimeProblemsTab data={d} onAskPrime={vi.fn()} />);
        const rows = [...document.querySelectorAll("[data-prime-problem]")].map((r) => r.getAttribute("data-prime-problem"));
        expect(rows).not.toContain("o5");
        expect(screen.getByText("Your work now").parentElement?.textContent).toMatch(/^Your work now2/);
    });

    it("says all is clear, with the last check and the oldest parcel on the road, when nothing needs anyone", () => {
        const calm: PrimeBoardData = { ...data(), views: new Map([["o4", view({})]]), orders: new Map([["o4", order("o4", "سارة")]]) };
        render(<PrimeProblemsTab data={calm} onAskPrime={vi.fn()} calm={{ checkedMinutesAgo: 3, oldest: { orderNumber: "1261103004", days: 2 } }} />);
        const quiet = document.querySelector("[data-prime-calm]");
        expect(quiet?.textContent).toContain("All clear");
        expect(quiet?.textContent).toContain("Last checked 3 min ago");
        expect(quiet?.textContent).toContain("oldest parcel on the road: 1261103004, 2 days");
        expect(document.querySelectorAll("[data-prime-problem]")).toHaveLength(0);
    });

    it("closes an order Prime delivered in part when the money agrees, else opens the order", () => {
        const base = data();
        const part = view({ status: "PART_DELIVERED", stepCode: "PART_SUCC", stepName: "تسليم جزئي" });
        const d: PrimeBoardData = {
            ...base,
            views: new Map([["o5", { ...part, receiptAmountIqd: -29_750 }], ["o6", { ...part, receiptAmountIqd: 20_000 }]]),
            orders: new Map([["o5", { ...order("o5", "زينب"), is_return: true, price: -34_750, delivery_fee: 5_000 }], ["o6", order("o6", "علي")]]),
        };
        render(<PrimeProblemsTab data={d} onAskPrime={vi.fn()} />);
        const rowOf = (id: string) => document.querySelector(`[data-prime-problem="${id}"]`) as HTMLElement;
        const close = rowOf("o5").querySelector('[data-prime-main="close"]') as HTMLElement;
        expect(close.textContent).toBe("Mark refunded");
        fireEvent.click(close);
        expect(closeDelivered).toHaveBeenCalledWith("o5");
        const fix = rowOf("o6").querySelector('[data-prime-main="fix"]') as HTMLElement;
        expect(fix.getAttribute("href")).toBe("/orders?order=o6");
        expect(rowOf("o6").textContent).toContain("Prime recorded 20,000, the order says 40,000");
    });

    it("filters by kind", () => {
        render(<PrimeProblemsTab data={data()} onAskPrime={vi.fn()} />);
        fireEvent.click(document.querySelector('[data-problem-filter="postponed"]') as HTMLElement);
        expect([...document.querySelectorAll("[data-prime-problem]")].map((r) => r.getAttribute("data-prime-problem"))).toEqual(["o2"]);
    });

    it("gives each row one main button and keeps call, WhatsApp and ask Prime under «…»", () => {
        const ask = vi.fn();
        render(<PrimeProblemsTab data={data()} onAskPrime={ask} />);
        const row = document.querySelector('[data-prime-problem="o1"]') as HTMLElement;
        expect(row.querySelector("[data-prime-main]")?.textContent).toBe("New attempt");
        openMenu(row);
        const menu = screen.getByRole("menu");
        expect(within(menu).getByText("Call").closest("a")?.getAttribute("href")).toBe("tel:07701234567");
        fireEvent.click(within(menu).getByText("WhatsApp"));
        expect(whatsapp).toHaveBeenCalledWith("07701234567", expect.stringContaining("could not reach you"), t);
        // A postponed parcel's main step is a WhatsApp to the customer; asking Prime sits in its menu.
        const postponed = document.querySelector('[data-prime-problem="o2"]') as HTMLElement;
        expect(postponed.querySelector("[data-prime-main]")?.getAttribute("data-prime-main")).toBe("whatsapp");
        openMenu(postponed);
        fireEvent.click(screen.getByText("Ask Prime"));
        expect(ask).toHaveBeenCalledWith("o2", undefined);
    });

    it("sends the failed-delivery warning by hand after showing the message, and shows when it went out", async () => {
        const views = new Map(data().views);
        views.set("o2", view({ status: "POSTPONED", stepCode: "POSTPONED", stepName: "مؤجل", warnedAt: "2026-11-04T12:05:00Z" }));
        views.set("o1", view({ stepCode: "RTN_WITHAGENT", stepName: "تعذر التوصيل", returnReason: "DENIED" }));
        const d: PrimeBoardData = { ...data(), views };
        render(<PrimeProblemsTab data={d} onAskPrime={vi.fn()} />);
        const row = document.querySelector('[data-prime-problem="o1"]') as HTMLElement;
        openMenu(row);
        fireEvent.click(screen.getByText("Send warning"));
        expect(screen.getByText(/حالته: رفض الطلب/)).toBeTruthy();
        fireEvent.click(screen.getByText("Send"));
        await waitFor(() => expect(warn).toHaveBeenCalledWith("o1"));
        // Handled parcels and ones already warned get no button.
        const handled = document.querySelector('[data-prime-problem="o3"]') as HTMLElement;
        openMenu(handled);
        expect(screen.queryByText("Send warning")).toBeNull();
        const warned = document.querySelector('[data-prime-problem="o2"]') as HTMLElement;
        expect(warned.querySelector("[data-prime-warned]")?.textContent).toContain("automatic");
    });

    it("marks a parcel handled with a note, and takes the mark off", async () => {
        render(<PrimeProblemsTab data={data()} onAskPrime={vi.fn()} />);
        const row = document.querySelector('[data-prime-problem="o1"]') as HTMLElement;
        openMenu(row);
        fireEvent.click(screen.getByText("Handled"));
        fireEvent.change(screen.getByPlaceholderText(/Called, customer/), { target: { value: "Will answer at 6" } });
        fireEvent.click(screen.getByText("Mark handled"));
        await waitFor(() => expect(mark).toHaveBeenCalledWith({ action: "handled", orderId: "o1", note: "Will answer at 6" }));

        const done = document.querySelector('[data-prime-problem="o3"]') as HTMLElement;
        openMenu(done);
        fireEvent.click(screen.getByText("Not handled"));
        await waitFor(() => expect(mark).toHaveBeenCalledWith({ action: "reopen", orderId: "o3" }));
    });

    it("marks a parcel handled with one tap on what the customer said on the call", async () => {
        render(<PrimeProblemsTab data={data()} onAskPrime={vi.fn()} />);
        const row = document.querySelector('[data-prime-problem="o1"]') as HTMLElement;
        openMenu(row);
        fireEvent.click(screen.getByText("Handled"));
        fireEvent.click(document.querySelector('[data-call-result="noAnswer"]') as HTMLElement);
        await waitFor(() => expect(mark).toHaveBeenCalledWith({ action: "handled", orderId: "o1", note: "No answer" }));
    });

    it("marks every picked parcel handled with one note, and handled rows cannot be picked", async () => {
        render(<PrimeProblemsTab data={data()} onAskPrime={vi.fn()} />);
        expect(within(document.querySelector('[data-prime-problem="o3"]') as HTMLElement).queryByRole("checkbox")).toBeNull();
        fireEvent.click(within(document.querySelector('[data-prime-problem="o1"]') as HTMLElement).getByRole("checkbox"));
        fireEvent.click(within(document.querySelector('[data-prime-problem="o2"]') as HTMLElement).getByRole("checkbox"));
        fireEvent.change(screen.getByLabelText("What happened? (optional)"), { target: { value: "Called all" } });
        fireEvent.click(screen.getByText("Handled (2)"));
        await waitFor(() => expect(mark).toHaveBeenCalledTimes(2));
        expect(mark).toHaveBeenCalledWith({ action: "handled", orderId: "o1", note: "Called all" });
        expect(mark).toHaveBeenCalledWith({ action: "handled", orderId: "o2", note: "Called all" });
    });

    it("counts the parcels handled today and shows a parcel's open ticket on its row", () => {
        const ticket = { ticketId: 1, caseId: 1, orderId: "o2", orderNumber: "1", customerName: null, subject: null, open: true, latestMessage: "We will retry", at: null };
        render(<PrimeProblemsTab data={data()} onAskPrime={vi.fn()} tickets={[ticket, { ...ticket, ticketId: 2, orderId: "o1", open: false }]} />);
        expect(document.querySelector("[data-handled-today]")?.textContent).toBe("Handled today: 1");
        expect(document.querySelector('[data-prime-problem="o2"] [data-problem-ticket]')?.textContent).toContain("We will retry");
        expect(document.querySelector('[data-prime-problem="o1"] [data-problem-ticket]')).toBeNull();
    });

    it("shows the automatic failed-delivery WhatsApp as a chip that opens its switch", () => {
        render(<PrimeProblemsTab data={data()} onAskPrime={vi.fn()} />);
        const chip = document.querySelector("[data-prime-wa-chip]") as HTMLElement;
        expect(chip.getAttribute("data-prime-wa-chip")).toBe("off");
        expect(document.querySelector("[data-prime-failed-notice]")).toBeNull();
        fireEvent.click(chip);
        const row = document.querySelector("[data-prime-failed-notice]") as HTMLElement;
        expect(within(row).getByText("Automatic WhatsApp on failed delivery")).toBeTruthy();
        fireEvent.click(within(row).getByRole("switch"));
        expect(notice.setEnabled).toHaveBeenCalledWith(true);
    });

    it("opens the parcel in a side drawer", async () => {
        render(<PrimeProblemsTab data={data()} onAskPrime={vi.fn()} />);
        fireEvent.click(within(document.querySelector('[data-prime-problem="o1"]') as HTMLElement).getByText("حيدر"));
        await waitFor(() => expect(screen.getByTestId("panel")).toBeTruthy());
        expect(screen.getByText("Parcel 1261103001")).toBeTruthy();
    });

    it("names Prime's codes in words and never shows a raw code", () => {
        const views = new Map(data().views);
        views.set("o1", view({ stepCode: "RTN_WITHAGENT", stepName: "تعذر التوصيل", returnReason: "ST_NOT_AVAILABLE" }));
        views.set("o2", view({ status: "POSTPONED", stepCode: "POSTPONED", stepName: "مؤجل", postponeReason: "CUST_NOT_AVAILABLE" }));
        render(<PrimeProblemsTab data={{ ...data(), views }} onAskPrime={vi.fn()} />);
        expect(document.querySelector('[data-prime-problem="o1"] [data-prime-reason]')?.textContent).toBe("Unknown reason");
        expect(document.querySelector('[data-prime-problem="o2"] [data-prime-reason]')?.textContent).toBe("الزبون غير متواجد");
        expect(document.body.textContent).not.toContain("ST_NOT_AVAILABLE");
    });

    it("shows each row's amount and wait, and sorts by the biggest amount", () => {
        const base = data();
        render(<PrimeProblemsTab data={{ ...base, cash: new Map([["o1", 25_000], ["o2", 60_000]]) }} onAskPrime={vi.fn()} />);
        const ids = () => [...document.querySelectorAll("[data-prime-problem]")].map((r) => r.getAttribute("data-prime-problem"));
        expect(document.querySelector('[data-prime-problem="o2"] [data-prime-row-money]')?.textContent).toContain("60,000IQD");
        expect(ids()).toEqual(["o1", "o2", "o3"]);
        fireEvent.click(document.querySelector("[data-prime-sort]") as HTMLElement);
        fireEvent.click(document.querySelector('[data-prime-sort-option="money"]') as HTMLElement);
        // Handled parcels stay at the bottom whatever the order.
        expect(ids()).toEqual(["o2", "o1", "o3"]);
    });

    it("finds a parcel by case number, order number or phone and opens its journey", async () => {
        render(<PrimeProblemsTab data={data()} onAskPrime={vi.fn()} />);
        const search = screen.getByLabelText("Case number, phone or order number");
        fireEvent.change(search, { target: { value: "9999" } });
        fireEvent.submit(search.closest("form") as HTMLFormElement);
        expect(screen.getByText("No parcel with this number.")).toBeTruthy();

        fireEvent.change(search, { target: { value: "1261103004" } });
        fireEvent.submit(search.closest("form") as HTMLFormElement);
        await waitFor(() => expect(screen.getByText("Parcel 1261103004")).toBeTruthy());
    });

    it("says the next step and why on each row, and lists today's calls with one tap for what the customer said", async () => {
        const d = data();
        const views = new Map(d.views);
        views.set("o1", view({ status: "CNCL", stepCode: "RTN_WITHAGENT", returnReason: "NO_ANSWER" }));
        views.set("o2", view({ status: "CNCL", stepCode: "RTN_WITHAGENT", returnReason: "DENIED" }));
        render(<PrimeProblemsTab data={{ ...d, views }} onAskPrime={vi.fn()} />);
        const refused = document.querySelector('[data-prime-problem="o2"]') as HTMLElement;
        expect(refused.querySelector("[data-prime-next]")?.getAttribute("data-prime-next")).toBe("refused");
        fireEvent.click(refused.querySelector("[data-prime-main]") as HTMLElement);
        await waitFor(() => expect(mark).toHaveBeenCalledWith({ action: "handled", orderId: "o2", note: "The customer refused it, waiting for its return" }));
        fireEvent.click(document.querySelector("[data-prime-calls]") as HTMLElement);
        const calls = document.querySelectorAll("[data-prime-call]");
        expect([...calls].map((c) => c.getAttribute("data-prime-call"))).toEqual(["o1"]);
        fireEvent.click(calls[0].querySelector('[data-call-result="noAnswer"]') as HTMLElement);
        await waitFor(() => expect(mark).toHaveBeenLastCalledWith({ action: "handled", orderId: "o1", note: "No answer" }));
        expect(await screen.findByText("1 of 1 done")).toBeTruthy();
    });

    it("drafts the ticket that stops a delivery", () => {
        const ask = vi.fn();
        render(<PrimeProblemsTab data={data()} onAskPrime={ask} />);
        openMenu(document.querySelector('[data-prime-problem="o1"]') as HTMLElement);
        fireEvent.click(screen.getByText("Stop the delivery"));
        expect(ask).toHaveBeenCalledWith("o1", { text: expect.stringContaining("Please stop delivering order"), subject: "UPDATE_STATUS_RQS" });
    });

    it("asks for the right address with a link in the customer's chat, and closes the empty tab when there is no link", async () => {
        const d = data();
        const wrongPlace = new Map(d.views).set("o1", view({ stepCode: "RTN_WITHAGENT", returnReason: "RCV_DIFFERENT_FDE" }));
        const chat = { closed: false, close: vi.fn(), location: { href: "" } };
        const opened = vi.spyOn(window, "open").mockReturnValue(chat as unknown as Window);
        render(<PrimeProblemsTab data={{ ...d, views: wrongPlace }} onAskPrime={vi.fn()} />);
        const ask = () => screen.getByRole("button", { name: "Ask for address" }) as HTMLButtonElement;
        addressLink.mockResolvedValueOnce("https://rose.example/address/tok");
        fireEvent.click(ask());
        await waitFor(() => expect(decodeURIComponent(chat.location.href)).toContain("https://rose.example/address/tok"));
        expect(chat.location.href).toContain("wa.me/9647701234567");
        await waitFor(() => expect(ask().disabled).toBe(false));
        addressLink.mockRejectedValueOnce(new Error("down"));
        fireEvent.click(ask());
        await waitFor(() => expect(chat.close).toHaveBeenCalled());
        opened.mockRestore();
    });

    it("shows the address the customer sent, and sends the parcel again with it", () => {
        const answers = new Map([["o1", { orderId: "o1", address: "Hilla, near the mosque", lat: null, lng: null, answeredAt: "2026-11-04T18:00:00Z" }]]);
        render(<PrimeProblemsTab data={data()} onAskPrime={vi.fn()} answers={answers} />);
        const row = document.querySelector("[data-prime-problem=o1]") as HTMLElement;
        expect(row.querySelector("[data-prime-answered]")?.textContent).toContain("Hilla, near the mosque");
        expect(row.querySelector("[data-prime-next]")?.getAttribute("data-prime-next")).toBe("addressIn");
        expect(row.querySelector("[data-prime-main]")?.getAttribute("data-prime-main")).toBe("resend");
    });
});
