// @vitest-environment jsdom
// The retry button on every error screen loads the page again. `reset`, which
// they used, only redraws what the browser already has: after a server failure
// the button did nothing.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { LanguageProvider } from "@/components/providers/language-provider";

vi.mock("@/lib/report-error", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/order-telemetry", () => ({ reportOrderError: vi.fn() }));
vi.mock("@/components/support/contact-support-button", () => ({ ContactSupportButton: () => null }));

import AppError from "./error";
import CustomersError from "./customers/error";
import GlobalError from "./global-error";
import NotFound from "./not-found";
import OrdersError from "./orders/error";
import ProductsError from "./products/error";
import StoreEditError from "./store/edit/error";

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

const boom = new Error("boom");

describe("error screens", () => {
    it.each([
        ["app", AppError],
        ["orders", OrdersError],
        ["customers", CustomersError],
        ["products", ProductsError],
        ["store builder", StoreEditError],
    ])("%s: the button asks the server again", (_name, Screen) => {
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        const retry = vi.fn();
        render(<LanguageProvider><Screen error={boom} retry={retry} /></LanguageProvider>);
        fireEvent.click(screen.getByRole("button"));
        expect(retry).toHaveBeenCalledTimes(1);
    });

    it("the last-resort screen reloads the whole page", () => {
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        const reload = vi.fn();
        vi.stubGlobal("location", { reload });
        render(<GlobalError error={boom} />);
        fireEvent.click(screen.getByRole("button"));
        expect(reload).toHaveBeenCalledTimes(1);
    });

    it("the store builder's screen and the not-found page speak Arabic", () => {
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        const builder = render(<LanguageProvider><StoreEditError error={boom} retry={() => undefined} /></LanguageProvider>);
        expect(builder.container.textContent).not.toMatch(/[A-Za-z]/);
        builder.unmount();
        const missing = render(<LanguageProvider><NotFound /></LanguageProvider>);
        expect(screen.getByRole("heading").textContent).toBe("هاي الصفحة مو موجودة");
        expect(missing.container.textContent).not.toMatch(/[A-Za-z]/);
        expect(screen.getByRole("link").getAttribute("href")).toBe("/orders");
    });
});
