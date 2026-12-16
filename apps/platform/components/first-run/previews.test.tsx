// @vitest-environment jsdom

import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { LanguageProvider, loadEnglish } from "@/components/providers/language-provider";
import { ar } from "@/lib/i18n-ar";
import { CustomersFirstRunPreview, FinancesFirstRunPreview, OrdersFirstRunPreview, ProductsFirstRunPreview } from "./previews";

let en: Record<string, string>;
beforeAll(async () => {
    en = await loadEnglish();
    localStorage.setItem("schneiders_language", "en");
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
        for (const n of [1, 2, 3]) keys.push(`ex.product.${n}`);
        for (const photo of ["perfume", "fabric", "clothes", "gift"]) keys.push(`ex.photo.${photo}`);
        keys.push(
            ...["new", "confirmed", "courier", "delivered", "newOrder"].map((id) => `ex.status.${id}`),
            ...["profit", "sales", "courier"].map((id) => `ex.money.${id}`),
            ...["vip", "back", "risk"].map((id) => `ex.tag.${id}`),
            ...["selling", "low", "out"].map((id) => `ex.stock.${id}`),
            "ex.orders",
            "ex.left",
        );
        for (const key of keys) {
            expect(en[key], `en ${key}`).toBeTruthy();
            expect(ar[key], `ar ${key}`).toBeTruthy();
        }
    });
});
