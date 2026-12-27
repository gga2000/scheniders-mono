import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GovernorateShippingConfig } from "@scheniders/shared";

const prices = vi.hoisted(() => ({ shipping: null as GovernorateShippingConfig | null }));
vi.mock("@/hooks/use-store-shipping", () => ({ useStoreShipping: () => ({ data: prices.shipping }) }));
const typed = vi.hoisted(() => ({ known: true, adds: true, canChange: true, setAdds: vi.fn(async (_next: boolean) => ({ success: true })) }));
vi.mock("@/hooks/use-adds-delivery", () => ({ useAddsDelivery: () => typed }));
vi.mock("@/hooks/use-live-offers", () => ({ useLiveOffers: () => ({ live: undefined, isError: false }) }));
const toasts = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn() }));
vi.mock("@/hooks/use-toast", () => ({ toast: toasts }));
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (key: string, vars?: Record<string, string>) => (vars ? `${key} ${Object.values(vars).join(" ")}` : key), language: "ar" }),
    useTextDir: () => "rtl",
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@tanstack/react-query", async (orig) => ({
    ...(await orig<typeof import("@tanstack/react-query")>()),
    useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ session: null }) }));
vi.mock("@/hooks/use-products-crud", () => ({ useProductsCrud: () => ({ products: [] }) }));
vi.mock("@/hooks/use-floor-prices", () => ({ useLineFloors: (lines: readonly unknown[]) => lines.map(() => null) }));
vi.mock("@/hooks/use-customer-credit", () => ({ useCreditCard: () => ({ data: undefined }) }));
vi.mock("@/hooks/use-order-drafts", () => ({
    useOrderDrafts: () => ({ data: [] }),
    useOrderDraftActions: () => ({ save: async () => undefined, remove: async () => undefined }),
}));
vi.mock("@/app/actions/orders", () => ({ checkOrderLimitsAction: vi.fn(async () => ({ allowed: true })) }));
vi.mock("../quick-add-row", () => ({ QuickAddRow: () => null }));
vi.mock("./prime-fee-line", () => ({ PrimeFeeLine: () => null }));

import { CreateOrderWindowProducts } from "./create-order-window-products";
import { useCreateOrderModel } from "./use-create-order-model";
import { useCreateOrderMoney } from "./use-create-order-money";

afterEach(cleanup);
beforeEach(() => {
    Object.assign(typed, { known: true, adds: true, canChange: true });
    typed.setAdds.mockReset().mockResolvedValue({ success: true });
    toasts.success.mockClear();
    toasts.error.mockClear();
    prices.shipping = { default_rate: { fee_iqd: 8000 }, rates: { BG: { fee_iqd: 7000 } } };
});

function Products({ city }: { city: string }) {
    const m = useCreateOrderModel({
        open: true, onClose: () => undefined, onCreate: vi.fn(),
        initialData: { customer_name: "زينب", city, items: [{ product_id: "p1", name: "عطر", price: 25000, quantity: 1 }] },
    });
    return <CreateOrderWindowProducts m={m} money={useCreateOrderMoney(m)} />;
}

const note = () => document.querySelector("[data-delivery-not-added]");
const fee = () => screen.queryByRole<HTMLInputElement>("spinbutton", { name: "orderDetail.deliveryFee" });
const total = () => document.querySelector("[data-create-order-total]")?.textContent;
const stop = () => screen.queryByRole("button", { name: "orders.stopDelivery.press" });

describe("New order window, delivery under the total", () => {
    it("starts with the shop's price for the governorate on the order, named with it", () => {
        render(<Products city="بغداد" />);
        expect(screen.getByRole("button", { name: "orders.create.deliveryTo لبغداد" }).getAttribute("aria-pressed")).toBe("true");
        expect(fee()?.value).toBe("7000");
        expect(total()).toContain("32,000");
        expect(note()).toBeNull();
        expect(stop()).toBeNull();
    });

    it("says the shop's price once it is taken off, and stops adding it to every order in one press", async () => {
        render(<Products city="بغداد" />);
        fireEvent.click(screen.getByRole("button", { name: "orders.create.deliveryTo لبغداد" }));
        expect(fee()).toBeNull();
        expect(total()).toContain("25,000");
        expect(note()?.textContent).toMatch(/^orders\.create\.deliveryNotAdded بغداد .*7,000/);

        fireEvent.click(stop()!);
        await waitFor(() => expect(toasts.success).toHaveBeenCalledTimes(1));
        expect(typed.setAdds).toHaveBeenCalledWith(false);
        const [title, { action }] = toasts.success.mock.calls[0];
        expect(title).toBe("orders.stopDelivery.done");
        action.onClick();
        expect(typed.setAdds).toHaveBeenLastCalledWith(true);
    });

    it("says so when it could not be stopped, and promises nothing", async () => {
        typed.setAdds.mockResolvedValue({ success: false });
        render(<Products city="بغداد" />);
        fireEvent.click(screen.getByRole("button", { name: "orders.create.deliveryTo لبغداد" }));
        fireEvent.click(stop()!);
        await waitFor(() => expect(toasts.error).toHaveBeenCalledWith("orders.stopDelivery.failed", "orders.stopDelivery.failedBody"));
        expect(toasts.success).not.toHaveBeenCalled();
    });

    it("says nothing of it in a shop that stopped it, that delivers free, or before a governorate is picked", () => {
        const quiet = (city: string) => {
            render(<Products city={city} />);
            expect(note()).toBeNull();
            expect(stop()).toBeNull();
            expect(total()).toContain("25,000");
            cleanup();
        };
        typed.adds = false;
        quiet("بغداد");
        typed.adds = true;
        prices.shipping = { default_rate: { fee_iqd: 0 } };
        quiet("بغداد");
        prices.shipping = null;
        quiet("");
    });
});
