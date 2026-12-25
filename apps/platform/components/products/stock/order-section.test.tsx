import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { buyRows } from "@/lib/products/buy-plan";
import type { OrderOnTheWay } from "@/lib/products/on-the-way";
import { pulseMap, type Pulse } from "@/lib/products/stock-pulse";
import type { Product, ProductSupplier } from "@/types/product";

const save = vi.hoisted(() => vi.fn());
const openChat = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ language: "en", t: (k: string, v?: Record<string, string | number>) => (v ? `${k} ${Object.values(v).join(" ")}` : k) }),
    useTextDir: () => "ltr",
}));
vi.mock("@/hooks/use-tenant", () => ({ useTenant: () => ({ data: { business_name: "My shop" } }) }));
vi.mock("@/hooks/use-supplier-order", () => ({ useSupplierOrder: () => ({ mutateAsync: save, isPending: false }) }));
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
/** Sold by the kilo in steps of 250 g: 8 steps are 2 kg, at 3,000 a step. */
const nuts = { ...base, id: "nuts", name: "Nuts", cost: 3000, stock_quantity: 8, sell_unit: "kg", unit_step: 0.25 } as Product;
const pulse = (id: string, sold: number, variantId: string | null = null): Pulse => ({ productId: id, variantId, sold30: sold, sold90: sold * 3, lastSoldAt: null, lastInAt: null, shelf30: 30, shelf90: 90 });
const pulses = pulseMap([pulse("shirt", 60), pulse("shirt", 30, "m"), pulse("shirt", 30, "l"), pulse("oil", 0)]);
const suppliers = new Map<string, ProductSupplier[]>([
    ["shirt", [{ id: "s1", supplier_name: "Mill", supplier_contact: "07701234567", lead_time_days: 7, is_primary: true, unit_cost: 6500 } as ProductSupplier]],
]);
const products = [shirt, oil, nuts];

const show = (canSeeCost = true, orders: OrderOnTheWay[] = []) =>
    render(
        <OrderSection
            rowsFor={(cover) => buyRows(products, suppliers, pulses, new Map(), cover)}
            products={products}
            suppliers={suppliers}
            pulses={pulses}
            orders={orders}
            coming={new Map()}
            now={NOW}
            canSeeCost={canSeeCost}
        />,
    );
const total = () => screen.getByRole("textbox", { name: "stockTab.order.qty Shirt" }) as HTMLInputElement;
const sizes = () => ["M", "L"].map((s) => (screen.getByRole("textbox", { name: `stockTab.order.qty ${s}` }) as HTMLInputElement).value);
const add = (name: string) => {
    fireEvent.click(screen.getByTestId("stock-order-add"));
    fireEvent.click(within(screen.getByTestId("offers-product-search")).getByText(name));
};

beforeEach(() => {
    vi.clearAllMocks();
    save.mockResolvedValue({ number: "PO-7", sent: true });
});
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

it("saves only the sizes asked for, at the supplier's price, then opens the chat with the same list", async () => {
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
    await waitFor(() => expect(openChat).toHaveBeenCalled());
    const [phone, message] = openChat.mock.calls[0];
    expect(phone).toBe("07701234567");
    expect(message).toContain("L × 8");
    expect(message).not.toContain("M ×");
});

it("asks for a missing cost, and links the product added by hand to this supplier", () => {
    show();
    add("Oil");
    const send = () => screen.getByTestId("stock-order-send") as HTMLButtonElement;
    fireEvent.change(screen.getByRole("textbox", { name: "stockTab.order.qty Oil" }), { target: { value: "5" } });
    expect(send().disabled).toBe(true);
    expect(screen.getByTestId("stock-order-missing").textContent).toBe("stockTab.order.needCost Oil");
    fireEvent.change(screen.getByRole("textbox", { name: "stockTab.order.unitCost Oil" }), { target: { value: "3000" } });
    fireEvent.click(send());
    expect(save.mock.calls[0][0].unlinked).toEqual(["oil"]);
    expect(save.mock.calls[0][0].order.lines).toContainEqual({ productId: "oil", variantId: null, quantityOrdered: 5, unitCost: 3000 });
});

it("reads and types a product sold by the kilo in kilos, keeps whole steps, and never adds them up with pieces", () => {
    show(true, [
        { id: "po", number: "PO-1", status: "draft", supplier: "mill", expected: null, pieces: 20, products: [{ id: "rice", name: "Rice", pieces: 20, sell_unit: "kg", unit_step: 0.25, sizes: [] }] },
    ]);
    // The draft's own line, on the strip and in the message.
    expect(screen.getByTestId("stock-on-the-way").textContent).toContain("Rice × 5 kg");
    const message = () => screen.getByTestId("stock-order-message").textContent;
    expect(message()).toContain("• Rice × 5 kg");
    add("Nuts");
    expect(screen.getAllByTestId("stock-order-line")[1].textContent).toContain("stockTab.order.have 2 kg");
    fireEvent.change(screen.getByRole("textbox", { name: "stockTab.order.qty Nuts" }), { target: { value: "10" } });
    expect(message()).toContain("• Nuts × 10 kg");
    expect(message()).not.toContain("stockTab.order.sum");
    // 3,000 a step is 12,000 a kilo, shown and typed as such.
    const cost = screen.getByRole("textbox", { name: "stockTab.order.costOf sellUnit.kg Nuts" }) as HTMLInputElement;
    expect(cost.value).toBe("12,000");
    fireEvent.change(cost, { target: { value: "14000" } });
    fireEvent.click(screen.getByTestId("stock-order-send"));
    expect(save.mock.calls[0][0].order.lines).toContainEqual({ productId: "nuts", variantId: null, quantityOrdered: 40, unitCost: 3500 });
});

it("names the size that ran out, and says a product with pieces left runs out today, not that it is out", () => {
    const row = (stock: Product, sold: Pulse[]) =>
        render(
            <OrderSection rowsFor={(cover) => buyRows([stock], suppliers, pulseMap(sold), new Map(), cover)} products={[stock]} suppliers={suppliers} pulses={pulseMap(sold)} orders={[]} coming={new Map()} now={NOW} canSeeCost />,
        );
    const sizes = (m: number, l: number) => ({ ...shirt, variants: [{ id: "m", name: "M", stock_quantity: m }, { id: "l", name: "L", stock_quantity: l }] }) as Product;
    const line = () => screen.getByTestId("stock-order-line").querySelector("p + p")?.textContent;
    row(sizes(12, 0), [pulse("shirt", 60), pulse("shirt", 30, "m"), pulse("shirt", 30, "l")]);
    expect(line()).toContain("stockTab.order.outSize L");
    cleanup();
    row(sizes(0, 0), [pulse("shirt", 60), pulse("shirt", 30, "m"), pulse("shirt", 30, "l")]);
    expect(line()).toContain("stockTab.order.outSizes 2");
    cleanup();
    row({ ...oil, stock_quantity: 8 }, [pulse("oil", 300)]);
    expect(line()).toContain("stockTab.order.today");
    cleanup();
    row({ ...oil, stock_quantity: 0 }, [pulse("oil", 300)]);
    expect(line()).toMatch(/^stockTab\.order\.out ·/);
});

it("shows no money and cannot save for someone who may not see cost", () => {
    show(false);
    expect((screen.getByTestId("stock-order-send") as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId("stock-order-missing").textContent).toBe("stockTab.order.noCostAccess");
    expect(document.body.textContent).not.toMatch(/IQD|د\.ع/);
});
