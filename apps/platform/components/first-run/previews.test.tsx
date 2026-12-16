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
    it("stamps the rows as examples and hides them from screen readers; the only control is the next step", () => {
        show(<OrdersFirstRunPreview onNewOrder={() => {}} />);
        const stamp = screen.getByText("Example · not your orders");
        expect(stamp.closest("[aria-hidden='true']")).not.toBeNull();
        expect(screen.getByTestId("orders-first-run-preview").querySelectorAll("button, a")).toHaveLength(1);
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
        const rows: Record<string, string[]> = {
            "orders.firstRun": ["confirmed", "courier", "delivered"],
            "customers.firstRun": ["vip", "steady", "risky"],
            "products.firstRun": ["selling", "low", "out"],
            "fin.firstRun": ["sales", "courier", "profit"],
        };
        const gains: Record<string, string[]> = {
            "orders.firstRun": ["confirm", "print", "money"],
            "customers.firstRun": ["history", "risk", "vip"],
            "products.firstRun": ["stock", "low", "store"],
            "fin.firstRun": ["profit", "courier", "costs"],
        };
        for (const prefix of Object.keys(rows)) {
            const keys = [
                ...["stamp", "title", "body", "cta", "hint"].map((k) => `${prefix}.${k}`),
                ...rows[prefix].flatMap((id) => ["who", "what", "status"].map((k) => `${prefix}.row.${id}.${k}`)),
                ...gains[prefix].map((id) => `${prefix}.gain.${id}`),
            ];
            for (const key of keys) {
                expect(en[key], `en ${key}`).toBeTruthy();
                expect(ar[key], `ar ${key}`).toBeTruthy();
            }
        }
    });
});
