import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { buyRows } from "@/lib/products/buy-plan";
import { pulseMap, type Pulse } from "@/lib/products/stock-pulse";
import type { Product, ProductSupplier } from "@/types/product";

const save = vi.hoisted(() => vi.fn());
const openChat = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ language: "en", t: (k: string, v?: Record<string, string | number>) => (v ? `${k} ${Object.values(v).join(" ")}` : k) }),
    useTextDir: () => "ltr",
}));
vi.mock("@/hooks/use-line-amount", () => ({ useLineAmount: () => ({ productCount: () => undefined }) }));
vi.mock("@/hooks/use-tenant", () => ({ useTenant: () => ({ data: { business_name: "My shop" } }) }));
vi.mock("@/hooks/use-supplier-order", () => ({ useSupplierOrder: () => ({ mutate: save, isPending: false }) }));
vi.mock("@/lib/open-whatsapp-chat", () => ({ openWhatsAppChat: openChat }));
vi.mock("@/components/products/supplies/po-actions", () => ({ PoActions: () => null }));

import { OrderSection } from "./order-section";

const NOW = Date.parse("2026-12-24T09:00:00Z");
const base = { created_at: "2026-01-01T00:00:00Z", product_type: "physical", price: 20000, reserved_quantity: 0 };
const shirt = {
    ...base,
    id: "shirt",
    name: "Shirt",
    cost: 7000,
    stock_quantity: 12,
    variants: [
        { id: "m", name: "M", stock_quantity: 10, display_order: 0 },
        { id: "l", name: "L", stock_quantity: 2, display_order: 1 },
    ],
} as Product;
const oil = { ...base, id: "oil", name: "Oil", cost: undefined, stock_quantity: 100 } as Product;
const pulse = (id: string, sold: number, variantId: string | null = null): Pulse => ({ productId: id, variantId, sold30: sold, sold90: sold * 3, lastSoldAt: null, lastInAt: null, shelf30: 30, shelf90: 90 });
const pulses = pulseMap([pulse("shirt", 60), pulse("shirt", 30, "m"), pulse("shirt", 30, "l"), pulse("oil", 0)]);
const suppliers = new Map<string, ProductSupplier[]>([
    ["shirt", [{ id: "s1", supplier_name: "Mill", supplier_contact: "07701234567", lead_time_days: 7, is_primary: true, unit_cost: 6500 } as ProductSupplier]],
]);
const products = [shirt, oil];

const show = (canSeeCost = true) =>
    render(
        <OrderSection
            rowsFor={(cover) => buyRows(products, suppliers, pulses, new Map(), cover)}
            products={products}
            suppliers={suppliers}
            pulses={pulses}
            orders={[]}
            coming={new Map()}
            now={NOW}
            canSeeCost={canSeeCost}
        />,
    );
const total = () => screen.getByRole("textbox", { name: "stockTab.order.qty Shirt" }) as HTMLInputElement;
const sizes = () => ["M", "L"].map((s) => (screen.getByRole("textbox", { name: `stockTab.order.qty ${s}` }) as HTMLInputElement).value);
const addOil = () => {
    fireEvent.click(screen.getByTestId("stock-order-add"));
    fireEvent.click(within(screen.getByTestId("offers-product-search")).getByText("Oil"));
};

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

it("splits a new total over the sizes, keeps a size typed by hand, and goes back to the suggestion", () => {
    show();
    // One a day each, 7 days to arrive and 30 to last: 37 less what is there.
    expect([total().value, ...sizes()]).toEqual(["62", "27", "35"]);
    fireEvent.change(total(), { target: { value: "20" } });
    expect(sizes()).toEqual(["6", "14"]);
    fireEvent.change(screen.getByRole("textbox", { name: "stockTab.order.qty L" }), { target: { value: "10" } });
    expect(total().value).toBe("16");
    fireEvent.click(screen.getByRole("button", { name: "stockTab.order.suggested 62" }));
    expect(sizes()).toEqual(["27", "35"]);
});

it("saves only the sizes asked for, at the supplier's price, then opens the chat with the same list", () => {
    save.mockImplementation((_vars, { onSuccess }) => onSuccess({ number: "PO-7", sent: true }));
    show();
    fireEvent.change(total(), { target: { value: "8" } });
    fireEvent.click(screen.getByTestId("stock-order-send"));
    expect(save.mock.calls[0][0]).toEqual({
        send: true,
        leadDays: 7,
        unlinked: [],
        order: {
            supplierName: "Mill",
            supplierContact: "07701234567",
            expectedDate: "2026-12-31",
            notes: null,
            lines: [{ productId: "shirt", variantId: "l", quantityOrdered: 8, unitCost: 6500 }],
        },
    });
    const [phone, message] = openChat.mock.calls[0];
    expect(phone).toBe("07701234567");
    expect(message).toContain("L × 8");
    expect(message).not.toContain("M ×");
});

it("asks for a missing cost, and links the product added by hand to this supplier", () => {
    show();
    addOil();
    const send = () => screen.getByTestId("stock-order-send") as HTMLButtonElement;
    fireEvent.change(screen.getByRole("textbox", { name: "stockTab.order.qty Oil" }), { target: { value: "5" } });
    expect(send().disabled).toBe(true);
    expect(screen.getByTestId("stock-order-missing").textContent).toBe("stockTab.order.needCost Oil");
    fireEvent.change(screen.getByRole("textbox", { name: "stockTab.order.unitCost Oil" }), { target: { value: "3000" } });
    fireEvent.click(send());
    expect(save.mock.calls[0][0].unlinked).toEqual(["oil"]);
    expect(save.mock.calls[0][0].order.lines).toContainEqual({ productId: "oil", variantId: null, quantityOrdered: 5, unitCost: 3000 });
});

it("shows no money and cannot save for someone who may not see cost", () => {
    show(false);
    expect((screen.getByTestId("stock-order-send") as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId("stock-order-missing").textContent).toBe("stockTab.order.noCostAccess");
    expect(document.body.textContent).not.toMatch(/IQD|د\.ع/);
});
