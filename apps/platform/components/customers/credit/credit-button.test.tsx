// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { CreditCard } from "@/lib/customer-credit";

const db = vi.hoisted(() => ({
    card: undefined as unknown,
    give: vi.fn(),
    takeBack: vi.fn(),
}));
vi.mock("@/hooks/use-customer-credit", () => ({
    useCreditCard: () => ({ data: db.card }),
    useGiveCredit: () => ({ mutate: db.give, isPending: false }),
    useTakeBackCredit: () => ({ mutate: db.takeBack, isPending: false }),
}));
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (key: string, vars?: Record<string, unknown>) => (vars ? `${key} ${Object.values(vars).join(" ")}` : key), language: "ar" }),
    useTextDir: () => "rtl",
}));
vi.mock("@/hooks/use-tenant", () => ({ useTenant: () => ({ data: { id: "shop", slug: "shop" } }) }));
vi.mock("@/hooks/use-storefront-url", () => ({ useStorefrontUrl: () => "https://shop.example" }));
const chat = vi.hoisted(() => ({ open: vi.fn() }));
vi.mock("@/lib/open-whatsapp-chat", () => ({ openWhatsAppChat: chat.open }));
const toasts = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn() }));
vi.mock("@/hooks/use-toast", () => ({ toast: toasts }));

const phone = vi.hoisted(() => ({ is: false }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => phone.is }));

import { CreditButton } from "./credit-button";

const card = (over: Partial<CreditCard> = {}): CreditCard => ({ left_iqd: 0, days: 60, can_give: true, room_iqd: 5_000, credits: [], ...over });
const show = (over?: Partial<CreditCard>) => {
    db.card = card(over);
    return render(<CreditButton to={{ phone: "07701234567", name: "زينب", order: { id: "o1", number: "4261224001" } }} className="" />);
};
const opener = () => document.querySelector<HTMLButtonElement>("[data-credit-button]");
const reason = (name: string) => screen.getByRole("button", { name: `credit.reason.${name}` });

beforeEach(() => {
    vi.clearAllMocks();
    phone.is = false;
});
afterEach(cleanup);

describe("sorry credit beside a customer's name", () => {
    it("gives the usual amount in two presses, for this order", () => {
        show();
        fireEvent.click(opener()!);
        fireEvent.click(reason("late"));
        expect(db.give).toHaveBeenCalledTimes(1);
        expect(db.give.mock.calls[0]?.[0]).toMatchObject({ phone: "07701234567", customerName: "زينب", amount: 5_000, reason: "late", orderId: "o1" });
    });

    it("opens as a sheet on a phone, with the same two presses", () => {
        phone.is = true;
        show();
        fireEvent.click(opener()!);
        expect(screen.getByRole("dialog", { name: "credit.title" })).toBeTruthy();
        fireEvent.click(reason("late"));
        expect(db.give.mock.calls[0]?.[0]).toMatchObject({ amount: 5_000, reason: "late", orderId: "o1" });
    });

    it("then offers the message with the link, and a way back", () => {
        show();
        fireEvent.click(opener()!);
        db.give.mockImplementation((_credit, options) =>
            options.onSuccess({ id: "c1", amount_iqd: 5_000, link_code: "0123456789abcdef0123", last_day: "2027-02-22", left_iqd: 5_000 }));
        fireEvent.click(reason("broken"));
        fireEvent.click(screen.getByRole("button", { name: "credit.sendWhatsapp" }));
        expect(chat.open.mock.calls[0]?.[0]).toBe("07701234567");
        expect(chat.open.mock.calls[0]?.[1]).toContain("https://shop.example/c/0123456789abcdef0123");
        fireEvent.click(screen.getByRole("button", { name: "credit.takeBack" }));
        expect(db.takeBack.mock.calls[0]?.[0]).toBe("c1");
    });

    it("asks for a word before «شي ثاني»", () => {
        show();
        fireEvent.click(opener()!);
        fireEvent.click(reason("other"));
        expect(db.give).not.toHaveBeenCalled();
        fireEvent.change(screen.getByPlaceholderText("credit.other.placeholder"), { target: { value: "الكرتون مفتوح" } });
        fireEvent.click(screen.getByRole("button", { name: "credit.other.give" }));
        expect(db.give.mock.calls[0]?.[0]).toMatchObject({ reason: "other", note: "الكرتون مفتوح" });
    });

    it("takes a typed amount only in steps of 250 inside the person's room", () => {
        show();
        fireEvent.click(opener()!);
        fireEvent.click(screen.getByRole("button", { name: "credit.otherAmount" }));
        const field = screen.getByRole("textbox", { name: "credit.otherAmount" });
        for (const [typed, ok] of [["3750", true], ["3700", false], ["9000", false], ["", false]] as const) {
            fireEvent.change(field, { target: { value: typed } });
            expect((reason("late") as HTMLButtonElement).disabled).toBe(!ok);
        }
    });

    it("says the limit is reached instead of offering an amount", () => {
        show({ left_iqd: 5_000, room_iqd: 0 });
        expect(opener()?.getAttribute("data-credit-button")).toBe("has");
        fireEvent.click(opener()!);
        expect(screen.getByText("credit.full")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "credit.reason.late" })).toBeNull();
    });

    it("stays out of the way of a person who may not give, unless the number has credit", () => {
        show({ can_give: false });
        expect(opener()).toBeNull();
        cleanup();
        show({ can_give: false, left_iqd: 2_500 });
        fireEvent.click(opener()!);
        expect(screen.queryByRole("group", { name: "credit.amount" })).toBeNull();
    });
});
