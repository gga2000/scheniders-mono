// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, renderHook } from "@testing-library/react";
import { DEFAULT_FOLLOW_UP_WINDOW } from "@/lib/follow-up-window";
import type { WaAutoSend, WaMessage, WaReply, WaView } from "@/lib/orders/whatsapp-steps";
import type { Order } from "@/types/order";
import { WhatsAppStepsPanel } from "./whatsapp-steps-panel";
import { useWaText, type WaPeople } from "./whatsapp-steps-text";

vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (key: string, params?: Record<string, unknown>) => (params ? `${key} ${JSON.stringify(params)}` : key), language: "en" }),
    useTextDir: () => "ltr",
}));

afterEach(cleanup);

const people: WaPeople = { of: () => ({ name: "Noor", avatar: null }) };
const order = { id: "o1", order_id: "4261207013", customer_name: "Hussein" } as Order;
const NOW = new Date("2026-12-06T23:30:00Z").getTime();
const AUTO: WaAutoSend = {
    enabled: true,
    reminders: true,
    reminderDelayHours: 6,
    discounts: true,
    discountDelayHours: 4,
    window: DEFAULT_FOLLOW_UP_WINDOW,
    discountPercent: 10,
};

function message(over: Partial<WaMessage>): WaMessage {
    return {
        key: over.key ?? "m1",
        purpose: "confirmation",
        at: "2026-12-06T23:01:00Z",
        sender: { kind: "bot" },
        via: "api",
        state: "delivered",
        deliveredAt: "2026-12-06T23:01:10Z",
        readAt: null,
        failure: null,
        ...over,
    };
}

const tap: WaReply = { key: "r1", at: "2026-12-06T23:06:00Z", action: "confirmed", button: "Confirm order", text: null };

function show(view: WaView) {
    const { result } = renderHook(() => useWaText(people));
    return render(<WhatsAppStepsPanel order={order} view={view} auto={AUTO} text={result.current} now={NOW} onClose={() => {}} onOpenHistory={() => {}} />);
}

const hero = (c: HTMLElement) => c.querySelector("[data-testid='whatsapp-steps-hero']") as HTMLElement;
const rows = (c: HTMLElement) => Array.from(c.querySelectorAll("li[data-kind]")).map((li) => li.getAttribute("data-kind"));

describe("WhatsAppStepsPanel", () => {
    it("opens on the answer, then lists the send and the tap in time order", () => {
        const { container } = show({
            strip: { mode: "done", line: { kind: "answered", action: "confirmed", by: "whatsapp", after: null, at: tap.at } },
            messages: [message({})],
            replies: [tap],
            discountPercent: 10,
        });
        expect(hero(container).dataset.tone).toBe("ok");
        expect(hero(container).textContent).toContain("orders.wa.done.confirmedWa");
        expect(rows(container)).toEqual(["message", "reply"]);
        expect(container.textContent).toContain("orders.wa.state.delivered");
        // The old green "order confirmed" chip and the read-receipt footer are gone: the top already says it.
        expect(container.textContent).not.toContain("orders.wa.reply.confirmed");
    });

    it("tells you to call, in amber, when the messages got no answer", () => {
        const { container } = show({
            strip: { mode: "running", steps: [], caption: { kind: "call" }, upcoming: [] },
            messages: [message({})],
            replies: [],
            discountPercent: 10,
        });
        expect(hero(container).dataset.tone).toBe("warn");
        expect(hero(container).textContent).toContain("orders.wa.hero.call");
    });

    it("says what goes next and shows it faded at the end of the list", () => {
        const at = "2026-12-07T08:00:00Z";
        const { container } = show({
            strip: {
                mode: "running",
                steps: [
                    { key: "confirmation", mark: "done", message: message({}), dueAt: null },
                    { key: "reminder", mark: "next", message: null, dueAt: at },
                    { key: "discount", mark: "off", message: null, dueAt: null },
                ],
                caption: { kind: "arrived", step: "confirmation", next: { step: "reminder", at } },
                upcoming: [{ step: "reminder", at }],
            },
            messages: [message({})],
            replies: [],
            discountPercent: 10,
        });
        expect(hero(container).dataset.tone).toBe("calm");
        expect(hero(container).textContent).toContain("orders.wa.hero.waiting");
        expect(hero(container).textContent).toContain("orders.wa.chip.upcoming");
        expect(rows(container)).toEqual(["message", "upcoming"]);
    });

    it("marks a failed send with its reason and never claims it was not read", () => {
        const { container } = show({
            strip: { mode: "done", line: { kind: "message", message: message({ state: "failed", deliveredAt: null, failure: "no_whatsapp" }) } },
            messages: [message({ state: "failed", deliveredAt: null, failure: "no_whatsapp" })],
            replies: [],
            discountPercent: 10,
        });
        expect(hero(container).dataset.tone).toBe("warn");
        expect(container.textContent).toContain("orders.wa.fail.no_whatsapp");
        expect(container.textContent).toContain("orders.wa.state.failed");
        expect(container.textContent).not.toContain("orders.wa.state.read");
    });
});
