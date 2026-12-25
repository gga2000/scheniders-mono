import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { LanguageProvider } from "@/components/providers/language-provider";
import type { ProductPhoto } from "@/lib/orders/line-photo";
import type { PhoneMarkFacts } from "@/lib/orders/phone-marks";
import type { Order } from "@/types/order";
import { MobileOrderCard } from "./MobileOrderCard";

vi.mock("@/components/orders/card/needs-you-ring", () => ({ NeedsYouRing: () => null }));
vi.mock("@/components/orders/card/shopper-band", () => ({ ShopperBand: () => null }));
vi.mock("@/hooks/use-products-query", () => ({
    useProductsQuery: ({ enabled, select }: { enabled: boolean; select: (rows: ProductPhoto[]) => unknown }) => ({ data: enabled ? select([{ id: "p1", name: "عود ملكي", image_url: "/oud.jpg" }]) : undefined }),
}));
vi.mock("@/hooks/use-line-amount", () => ({ useLineAmount: () => ({ isAmount: () => false, qty: (line: { quantity: number }) => `×${line.quantity}` }) }));

const PLAIN = {
    id: "o1",
    order_id: "4261225040",
    customer_name: "مريم صالح",
    phone: "07775110006",
    city: "البصرة",
    address_details: "العشار، قرب الجسر",
    status: "new",
    created_at: new Date(Date.now() - 3_600_000).toISOString(),
    items: [{ name: "عود ملكي 50 مل", price: 40_000, quantity: 1 }],
    price: 40_000,
    delivery_fee: 5_000,
    payment_status: "cod",
} as unknown as Order;
const NOTHING: PhoneMarkFacts = { blockedFor: null, customerOrders: 1, hasDuplicates: false, shopChargesDelivery: true };

function show(order: Partial<Order> = {}, facts: Partial<PhoneMarkFacts> = {}) {
    const presses = { onViewDetails: vi.fn(), onOpenStatus: vi.fn(), onOpenTemplatePanel: vi.fn() };
    const { container } = render(<LanguageProvider><MobileOrderCard order={{ ...PLAIN, ...order }} {...NOTHING} {...facts} {...presses} /></LanguageProvider>);
    return { ...presses, container, marks: () => [...container.querySelectorAll("[data-mark]")].map((mark) => mark.getAttribute("data-mark")) };
}

beforeEach(() => localStorage.setItem("schneiders_language", "ar"));
afterEach(cleanup);

describe("an order in the phone's list", () => {
    it("says who, how much, what and where to, and nothing more when nothing is special", () => {
        const { container, marks } = show();
        const text = container.textContent ?? "";
        for (const part of ["مريم صالح", "45,000", "عود ملكي 50 مل", "البصرة · العشار", "#4261225040", "جديد"]) expect(text).toContain(part);
        expect(text).not.toContain("قرب الجسر");
        expect(marks()).toEqual([]);
    });

    it("opens from its name, and its status, call and WhatsApp do their own thing", () => {
        const { onViewDetails, onOpenStatus, onOpenTemplatePanel } = show();
        fireEvent.click(screen.getByRole("button", { name: "مريم صالح" }));
        expect(onViewDetails).toHaveBeenCalledOnce();
        fireEvent.click(screen.getByTestId("phone-card-status"));
        expect(onOpenStatus).toHaveBeenCalledOnce();
        fireEvent.click(screen.getByRole("button", { name: /واتساب/ }));
        expect(onOpenTemplatePanel).toHaveBeenCalledOnce();
        expect(screen.getByRole("link", { name: "اتصل بالزبون" }).getAttribute("href")).toBe("tel:07775110006");
        expect(onViewDetails).toHaveBeenCalledOnce();
    });

    it("rings the second number when the first is wrong, and offers no call when both are", () => {
        show({ phone: "123", secondary_phone: "07901234567" });
        expect(screen.getByRole("link", { name: "اتصل بالزبون" }).getAttribute("href")).toBe("tel:07901234567");
        cleanup();
        show({ phone: "123" });
        expect(screen.queryByRole("link")).toBeNull();
        expect(screen.queryByRole("button", { name: /واتساب/ })).toBeNull();
    });

    it("borrows its product's photo when the order kept none, or the one it kept is dead", () => {
        const line = { ...PLAIN.items[0], product_id: "p1" };
        const { container } = show({ items: [line] });
        expect(container.querySelector("img")?.getAttribute("src")).toContain("oud.jpg");
        cleanup();
        const { container: second } = show({ items: [{ ...line, image_url: "/old.jpg" }] });
        expect(second.querySelector("img")?.getAttribute("src")).toContain("old.jpg");
        fireEvent.error(second.querySelector("img") as HTMLImageElement);
        expect(second.querySelector("img")?.getAttribute("src")).toContain("oud.jpg");
    });

    it("names the first product and counts the rest", () => {
        const { container } = show({ items: [...PLAIN.items.map((item) => ({ ...item, quantity: 2 })), { name: "عطر الورد", price: 1, quantity: 1 }, { name: "بخور", price: 1, quantity: 1 }] as Order["items"] });
        expect(container.textContent).toContain("×2");
        expect(container.textContent).toContain("+2");
        expect(container.textContent).not.toContain("عطر الورد");
    });

    it("shows the three most pressing marks and counts the rest", () => {
        const { container, marks } = show({ priority: "urgent", is_gift: true, is_test: true }, { blockedFor: "رفض متكرر", customerOrders: 4 });
        expect(marks()).toEqual(["risk", "urgent", "practice"]);
        expect(container.textContent).toContain("محظور");
        expect(container.textContent).toContain("+2");
    });

    it("a paid order says so where the amount to collect would be", () => {
        const { container } = show({ payment_status: "prepaid" });
        expect(container.textContent).toContain("واصل");
        expect(container.textContent).not.toContain("45,000");
    });
});
