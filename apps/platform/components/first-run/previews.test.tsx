// @vitest-environment jsdom

import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { LanguageProvider, loadEnglish } from "@/components/providers/language-provider";
import { ar } from "@/lib/i18n-ar";
import type { OrderCardProps } from "@/components/orders/card/use-order-card-model";
import type { PaginatedCustomer } from "@/hooks/use-paginated-customers";
import { CustomersFirstRunPreview, FinancesFirstRunPreview, OrdersFirstRunPreview, ProductsFirstRunPreview } from "./previews";

// The real Orders and Customers cards read the signed-in shop; here they only
// report what the examples hand them.
vi.mock("@/components/orders/order-card", () => ({
    OrderCard: ({ order, actionDock }: OrderCardProps) => (
        <div data-testid="order-card" data-id={order.order_id} data-status={order.status} data-dock={String(actionDock)}>
            {order.items?.map((item) => <span key={item.name} data-testid="order-photo" data-src={item.image_url ?? ""}>{item.name}</span>)}
        </div>
    ),
}));
vi.mock("@/components/customers/row-card/customer-row-card", () => ({
    CustomerRowCard: ({ customer }: { customer: PaginatedCustomer }) => (
        <div data-testid="customer-card" data-value={customer.value_tier} data-risk={customer.risk_level}>{customer.name}</div>
    ),
}));

let en: Record<string, string>;
beforeAll(async () => {
    en = await loadEnglish();
    localStorage.setItem("schneiders_language", "en");
    // jsdom has no media playback.
    vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(() => Promise.resolve());
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
});
afterEach(cleanup);

const show = (node: React.ReactNode) => render(<LanguageProvider>{node}</LanguageProvider>);

describe("first-run previews: the page as it looks when the shop is running (Ali, 16 Dec)", () => {
    it("stamps the scene as an example, hides it from screen readers, and leaves one control: the next step", () => {
        show(<OrdersFirstRunPreview onNewOrder={() => {}} />);
        expect(screen.getByText("Example · not your orders")).toBeTruthy();
        expect(screen.getByRole("heading").textContent?.replace(/\u00a0/g, " ")).toBe("Every order lands here, ready");
        expect(screen.getByTestId("example-orders").getAttribute("aria-hidden")).toBe("true");
        expect(screen.getByTestId("orders-first-run-preview").querySelectorAll("button, a")).toHaveLength(1);
    });

    it("draws the Orders page's own card, each with its product photo, docked like the device's Orders page", () => {
        show(<OrdersFirstRunPreview onNewOrder={() => {}} />);
        const cards = screen.getAllByTestId("order-card");
        expect(cards.map((c) => c.dataset.id)).toEqual(["1045", "1044", "1043", "1042", "1041"]);
        expect(cards.every((c) => c.dataset.dock === "true")).toBe(true);
        const photo = cards[0].querySelector<HTMLElement>("[data-testid=order-photo]");
        expect(photo?.dataset.src).toBe("/onboarding/products/perfume.webp");
        expect(photo?.textContent).toBe("Perfume 100 ml");
    });

    it("draws the Customers page's own card: a VIP, a regular, one to watch, one who refuses", () => {
        show(<CustomersFirstRunPreview />);
        const cards = screen.getAllByTestId("customer-card");
        expect(cards.map((c) => `${c.dataset.value}/${c.dataset.risk}`)).toEqual(["vip/clean", "good/clean", "good/caution", "newcomer/high"]);
    });

    it("draws each page's own scene", () => {
        show(<CustomersFirstRunPreview />);
        expect(screen.getByTestId("example-customers")).toBeTruthy();
        cleanup();
        show(<ProductsFirstRunPreview onAddProduct={() => {}} />);
        expect(screen.getByTestId("example-products")).toBeTruthy();
        cleanup();
        show(<FinancesFirstRunPreview />);
        expect(screen.getByTestId("example-money")).toBeTruthy();
    });

    it("Orders opens New order from its one button", () => {
        const onNewOrder = vi.fn();
        show(<OrdersFirstRunPreview onNewOrder={onNewOrder} />);
        fireEvent.click(screen.getByTestId("orders-first-run-preview-action"));
        expect(onNewOrder).toHaveBeenCalledTimes(1);
    });

    it("Customers and Finances send them to Orders, where both fill from", () => {
        show(<CustomersFirstRunPreview />);
        expect(screen.getByTestId("customers-first-run-preview-action").getAttribute("href")).toBe("/orders");
        cleanup();
        show(<FinancesFirstRunPreview />);
        expect(screen.getByTestId("finances-first-run-preview-action").getAttribute("href")).toBe("/orders");
    });

    it("Products shows no button to a member who may not add products", () => {
        show(<ProductsFirstRunPreview />);
        expect(screen.queryByTestId("products-first-run-preview-action")).toBeNull();
    });

    it("has every word in both languages", () => {
        const keys = ["orders", "customers", "products", "fin"].flatMap((page) => ["stamp", "title", "cta"].map((part) => `${page}.firstRun.${part}`));
        for (const n of [1, 2, 3, 4, 5, 6]) keys.push(`ex.person.${n}`, `ex.city.${n}`, `ex.area.${n}`);
        for (const photo of ["perfume", "fabric", "clothes", "gift"]) keys.push(`ex.photo.${photo}`);
        keys.push(
            ...["delivered", "newOrder"].map((id) => `ex.status.${id}`),
            ...["profit", "sales", "courier"].map((id) => `ex.money.${id}`),
            ...["selling", "low", "out"].map((id) => `ex.stock.${id}`),
            "ex.left",
        );
        for (const key of keys) {
            expect(en[key], `en ${key}`).toBeTruthy();
            expect(ar[key], `ar ${key}`).toBeTruthy();
        }
    });
});
