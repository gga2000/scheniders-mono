// @vitest-environment jsdom

import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { LanguageProvider, loadEnglish } from "@/components/providers/language-provider";
import { OrdersFirstRunPreview } from "./first-run-preview";

beforeAll(async () => {
    await loadEnglish();
    localStorage.setItem("schneiders_language", "en");
});
afterEach(cleanup);

describe("OrdersFirstRunPreview: the page as it looks when the shop is running (Ali, 16 Dec)", () => {
    it("stamps the rows as examples and keeps them out of the way of screen readers and clicks", () => {
        render(
            <LanguageProvider>
                <OrdersFirstRunPreview onNewOrder={() => {}} />
            </LanguageProvider>,
        );
        const stamp = screen.getByText("Example · not your orders");
        expect(stamp.closest("[aria-hidden='true']")).not.toBeNull();
        expect(screen.getByTestId("orders-first-run-preview").querySelectorAll("button")).toHaveLength(1);
    });

    it("opens New order from its one button", () => {
        const onNewOrder = vi.fn();
        render(
            <LanguageProvider>
                <OrdersFirstRunPreview onNewOrder={onNewOrder} />
            </LanguageProvider>,
        );
        fireEvent.click(screen.getByTestId("orders-first-run-new"));
        expect(onNewOrder).toHaveBeenCalledTimes(1);
    });
});
