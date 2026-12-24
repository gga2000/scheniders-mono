import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Order } from "@/types/order";

const prime = vi.hoisted(() => ({ map: new Map<string, { cancelledAt: string | null }>() }));
vi.mock("@/hooks/use-prime-shipments", () => ({ usePrimeShipments: () => prime.map }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k, language: "en" }) }));
vi.mock("@/hooks/use-toast", () => ({ toast: { error: vi.fn() } }));

import { DuplicateComparisonModal } from "./duplicate-comparison-modal";

afterEach(() => { cleanup(); prime.map.clear(); });

const line = (variant_id: string) => ({ product_id: "p1", variant_id, name: "Shirt", price: 10000, quantity: 1 });
const order = (id: string, over: Partial<Order> = {}) => ({
    id, order_id: id, customer_name: "Ali", phone: "07701234567", city: "x", address_details: "y", price: 10000,
    status: "confirmed", created_at: "2026-12-01T10:00:00Z", items: [line("red")], ...over,
}) as unknown as Order;

function show(current: Order, other: Order) {
    render(<DuplicateComparisonModal open onClose={vi.fn()} currentOrder={current} duplicateOrders={[other]}
        onMerge={vi.fn()} onMarkAsSameCustomer={vi.fn()} onCancelOrder={vi.fn()} onViewOrder={vi.fn()} />);
    return screen.getByText("orders.duplicate.mergeOrders").closest("button") as HTMLButtonElement;
}

describe("merge window", () => {
    it("lets two open orders merge", () => {
        expect(show(order("a"), order("b")).disabled).toBe(false);
    });

    it("refuses an order in transit and says why", () => {
        expect(show(order("a"), order("b", { status: "in_transit" })).disabled).toBe(true);
        expect(screen.getByRole("note").textContent).toBe("orders.duplicate.mergeBlocked.status");
    });

    it("refuses an order with a live parcel, not one whose parcel was cancelled", () => {
        prime.map.set("b", { cancelledAt: null });
        expect(show(order("a"), order("b")).disabled).toBe(true);
        cleanup();
        prime.map.set("b", { cancelledAt: "2026-12-02T00:00:00Z" });
        expect(show(order("a"), order("b")).disabled).toBe(false);
    });

    it("keeps two variants of one product on their own lines in the preview", () => {
        show(order("a"), order("b", { items: [line("blue")] as Order["items"] }));
        fireEvent.click(screen.getByText("orders.duplicate.mergePreview"));
        expect(screen.queryByText(/×2/)).toBeNull();
    });
});
