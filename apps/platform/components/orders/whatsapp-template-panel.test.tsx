// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { WaMessage, WaReply, WaView } from "@/lib/orders/whatsapp-steps";
import type { OrderMessage } from "@/lib/whatsapp-message-text";
import type { Order } from "@/lib/supabase";
import { authedFetch } from "@/lib/authed-fetch";
import { WhatsAppTemplatePanel } from "./whatsapp-template-panel";

vi.mock("@/hooks/use-order-page-url", () => ({ useOrderPageUrl: () => async () => "https://shop.example/my-order/open/x" }));
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (key: string, params?: Record<string, unknown>) => (params ? `${key} ${JSON.stringify(params)}` : key), language: "en" }),
    useTextDir: () => "ltr",
}));
vi.mock("@/hooks/use-record-contact", () => ({ useRecordContact: () => vi.fn() }));
vi.mock("@/hooks/use-toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
vi.mock("@/lib/authed-fetch", () => ({ authedFetch: vi.fn() }));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({ invalidateQueries: vi.fn() }) }));
vi.mock("@/components/settings/custom-whatsapp/whatsapp-preview", () => ({
    WhatsAppPreview: ({ text }: { text: string }) => <div data-testid="preview-text">{text}</div>,
}));

const state: { messages: WaMessage[]; replies: WaReply[]; view: WaView | null; handSendOn: boolean; auto: boolean } = {
    messages: [],
    replies: [],
    view: null,
    handSendOn: true,
    auto: false,
};
const messageCalls: { type: string; number: string }[] = [];

vi.mock("@/components/orders/card/use-wa-people", () => ({ useWaPeople: () => ({ of: () => null }) }));
vi.mock("@/hooks/use-order-whatsapp", () => ({ useOrderWhatsApp: () => ({ data: { rows: [], changes: [] } }) }));
vi.mock("@/hooks/use-wa-auto-send", () => ({
    useWaAutoSend: () =>
        state.auto
            ? { enabled: true, reminders: true, reminderDelayHours: 6, discounts: true, discountDelayHours: 4, window: { start: 9, end: 23 }, discountPercent: 10 }
            : null,
}));
vi.mock("@/hooks/use-auto-send-status", () => ({
    useAutoSendStatus: () => ({ data: { problem: null, lastSentAt: null, failedInRow: 0, handSendOn: state.handSendOn } }),
}));
vi.mock("@/hooks/use-whatsapp-message", () => ({
    STORE_CONTACT_MISSING: "store_contact_missing",
    useWhatsAppMessage: (_id: string, type: string, number: string) => {
        messageCalls.push({ type, number });
        const data: OrderMessage = {
            body: type === "discount" ? "Off {discount}: {discounted_price}" : `Hi {customer_name}, ${type}`,
            values: {
                customer_name: "Bilal",
                store_name: "Shop",
                order_number: "4261207016",
                products: "Fusion",
                address: "Baghdad",
                phone: "0773 283 4066",
                total: "92,500 د.ع",
                store_whatsapp: "07700000000",
                discount: "10%",
                discounted_price: "83,250 د.ع",
            },
            custom: false,
        };
        return { data, error: null, isError: false };
    },
}));
vi.mock("@/lib/orders/whatsapp-steps", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@/lib/orders/whatsapp-steps")>();
    return {
        ...actual,
        collectOrderWhatsApp: () => ({ messages: state.messages, replies: state.replies }),
        buildWaView: () => state.view,
    };
});

afterEach(() => {
    cleanup();
    state.messages = [];
    state.replies = [];
    state.view = null;
    state.handSendOn = true;
    state.auto = false;
    messageCalls.length = 0;
    vi.mocked(authedFetch).mockReset();
});

const order = {
    id: "o1",
    order_id: "4261207016",
    customer_name: "Bilal",
    phone: "07732834066",
    secondary_phone: null,
    price: 92500,
    status: "contacted",
    source: "storefront",
    created_at: "2026-12-07T00:10:00Z",
    contact_count: 1,
} as unknown as Order;

const confirmationSent: WaMessage = {
    key: "m1",
    purpose: "confirmation",
    at: "2026-12-07T00:12:00Z",
    sender: { kind: "bot" },
    via: "api",
    state: "delivered",
    deliveredAt: "2026-12-07T00:12:05Z",
    readAt: null,
    failure: null,
};

function show(props: Partial<Parameters<typeof WhatsAppTemplatePanel>[0]> = {}) {
    return render(<WhatsAppTemplatePanel open onClose={() => {}} order={order} templates={[]} {...props} />);
}

const checked = () => document.querySelector("[data-step][aria-checked='true']")?.getAttribute("data-step");
const tile = (step: string) => document.querySelector(`[data-step='${step}']`) as HTMLElement;
const sendButton = () => screen.getByTestId("wa-send");

describe("WhatsAppTemplatePanel", () => {
    it("picks the next message by itself and says once what happened to the one before", () => {
        state.messages = [confirmationSent];
        show();
        expect(checked()).toBe("reminder");
        expect(sendButton().textContent).toContain("orders.tpl.send.reminder");
        expect(tile("confirmation").textContent).toContain("orders.wa.state.delivered");
        // The tile says it; no second line repeats it (Ali 12-07, round 6).
        expect(screen.queryByText(/orders\.tpl\.line\./)).toBeNull();
    });

    it("lists what passed with the customer, his own words included, and what the bot sends next", () => {
        state.auto = true;
        state.messages = [confirmationSent];
        const reply: WaReply = { key: "r1", at: "2026-12-07T00:20:00Z", action: null, button: null, text: "بعد يومين" };
        state.view = {
            strip: {
                mode: "running",
                steps: [
                    { key: "confirmation", mark: "done", message: confirmationSent, dueAt: null },
                    { key: "reminder", mark: "next", message: null, dueAt: "2099-01-01T06:12:00Z" },
                    { key: "discount", mark: "next", message: null, dueAt: null },
                ],
                caption: null,
                upcoming: [],
            },
            messages: [confirmationSent],
            replies: [reply],
            discountPercent: 10,
        };
        show();
        const list = screen.getByRole("region", { name: "orders.tpl.history" });
        const rows = [...list.querySelectorAll("li")].map((li) => li.getAttribute("data-kind"));
        expect(rows).toEqual(["message", "reply", "upcoming", "upcoming"]);
        expect(list.textContent).toContain("بعد يومين");
    });

    it("leaves the list out when nothing has passed yet and the bot sends nothing", () => {
        show();
        expect(screen.queryByRole("region", { name: "orders.tpl.history" })).toBeNull();
    });

    it("shows the message the customer really gets, and puts the picked discount in without a new read", () => {
        show();
        expect(checked()).toBe("confirmation");
        expect(screen.getByTestId("preview-text").textContent).toBe("Hi Bilal, confirmation");

        fireEvent.click(tile("discount"));
        expect(checked()).toBe("discount");
        expect(screen.getByTestId("preview-text").textContent).toBe("Off 10%: 83,250 د.ع");
        fireEvent.click(screen.getByText("20%"));
        expect(screen.getByTestId("preview-text").textContent).toBe("Off 20%: 74,000 د.ع");
        expect(sendButton().textContent).toContain("orders.tpl.send.discountPct");
    });

    it("says when the bot sends the message by itself, so it is not sent twice", () => {
        state.auto = true;
        state.messages = [confirmationSent];
        state.view = {
            strip: {
                mode: "running",
                steps: [
                    { key: "confirmation", mark: "done", message: confirmationSent, dueAt: null },
                    { key: "reminder", mark: "next", message: null, dueAt: "2099-01-01T06:12:00Z" },
                    { key: "discount", mark: "next", message: null, dueAt: null },
                ],
                caption: null,
                upcoming: [],
            },
            messages: [confirmationSent],
            replies: [],
            discountPercent: 10,
        };
        show();
        expect(screen.getByText(/orders\.tpl\.bot\.due/).textContent).toContain("orders.wa.title.reminder");
        expect(tile("reminder").textContent).toContain("orders.tpl.tile.auto");
    });

    it("lets you pick the second number only when the order has one, and previews for that number", () => {
        show();
        expect(screen.queryByText("orders.tpl.pickNumber")).toBeNull();
        cleanup();

        show({ order: { ...order, secondary_phone: "07701452290" } as Order });
        expect(screen.getByText("orders.tpl.pickNumber")).toBeTruthy();
        expect(screen.queryByText("orders.tpl.waAsked")).toBeNull();
        fireEvent.click(screen.getByText("orders.tpl.secondNumber"));
        expect(messageCalls[messageCalls.length - 1]).toEqual({ type: "confirmation", number: "second" });
    });

    it("starts on the number the customer asked WhatsApp on, and marks it", () => {
        show({ order: { ...order, secondary_phone: "07701452290", whatsapp_contact_slot: "secondary" } as Order });
        const group = screen.getByRole("radiogroup", { name: "orders.tpl.pickNumber" });
        const picked = within(group).getByRole("radio", { checked: true });
        expect(picked.textContent).toContain("orders.tpl.secondNumber");
        expect(picked.textContent).toContain("orders.tpl.waAsked");
        expect(messageCalls[messageCalls.length - 1]).toEqual({ type: "confirmation", number: "second" });
    });

    it("bulk: sends only to those who still need it, with no number, open or copy", () => {
        show({ order: null, bulkOrders: [order, { ...order, id: "o2", contact_count: 0 } as Order] });
        expect(sendButton().textContent).toContain('orders.tpl.sendStepToN');
        expect(sendButton().textContent).toContain('"count":1');
        expect(screen.getByText(/orders\.tpl\.bulk\.skip/)).toBeTruthy();
        expect(screen.queryByText("orders.tpl.pickNumber")).toBeNull();
        expect(screen.queryByText("orders.tpl.openChat")).toBeNull();
        expect(screen.queryByLabelText("orders.tpl.copyMessage")).toBeNull();
    });

    it("says so and keeps the button off when the shop can't send from its number", () => {
        state.handSendOn = false;
        show();
        expect(screen.getByText("orders.tpl.sendingOff")).toBeTruthy();
        expect((sendButton() as HTMLButtonElement).disabled).toBe(true);
        expect(screen.getByText("orders.tpl.openChat")).toBeTruthy();
    });

    it("after a send, says it went and to which number", async () => {
        vi.mocked(authedFetch).mockResolvedValue({ status: 200, json: async () => ({ success: true }) } as Response);
        const onContactSent = vi.fn();
        show({ onContactSent });
        fireEvent.click(sendButton());
        await waitFor(() => expect(screen.getByText(/orders\.tpl\.done\.title/)).toBeTruthy());
        expect(onContactSent).toHaveBeenCalledWith("o1", 2);
        expect(screen.getByRole("status").textContent).toContain("0773");
    });
});
