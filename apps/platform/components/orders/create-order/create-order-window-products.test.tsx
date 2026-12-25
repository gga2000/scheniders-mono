import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GovernorateShippingConfig } from "@scheniders/shared";

const prices = vi.hoisted(() => ({ shipping: null as GovernorateShippingConfig | null }));
vi.mock("@/hooks/use-store-shipping", () => ({ useStoreShipping: () => ({ data: prices.shipping }) }));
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

function Products({ city }: { city: string }) {
    const m = useCreateOrderModel({
        open: true, onClose: () => undefined, onCreate: vi.fn(),
        initialData: { customer_name: "زينب", city, items: [{ product_id: "p1", name: "عطر", price: 25000, quantity: 1 }] },
    });
    return <CreateOrderWindowProducts m={m} money={useCreateOrderMoney(m)} />;
}

const note = () => document.querySelector("[data-delivery-not-added]");

describe("New order window, delivery under the total", () => {
    it("says the fee is not on the order, with the shop's price for the governorate, until it is added", () => {
        prices.shipping = { default_rate: { fee_iqd: 8000 }, rates: { BG: { fee_iqd: 7000 } } };
        render(<Products city="بغداد" />);
        expect(note()?.textContent).toMatch(/^orders\.create\.deliveryNotAdded بغداد .*7,000/);

        fireEvent.click(screen.getByRole("button", { name: "orderDetail.deliveryFee" }));
        expect(note()).toBeNull();
        expect((screen.getByRole("spinbutton", { name: "orderDetail.deliveryFee" }) as HTMLInputElement).value).toBe("7000");
    });

    it("says nothing where the shop delivers free, or before a governorate is picked", () => {
        prices.shipping = { default_rate: { fee_iqd: 0 } };
        render(<Products city="بغداد" />);
        expect(note()).toBeNull();
        cleanup();
        prices.shipping = null;
        render(<Products city="" />);
        expect(note()).toBeNull();
    });
});
