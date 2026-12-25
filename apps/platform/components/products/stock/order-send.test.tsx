import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { buyRows } from "@/lib/products/buy-plan";
import { pulseMap } from "@/lib/products/stock-pulse";
import type { Product } from "@/types/product";

const openChat = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ language: "en", t: (k: string) => k }), useTextDir: () => "ltr" }));
vi.mock("@/hooks/use-tenant", () => ({ useTenant: () => ({ data: { business_name: "My shop" } }) }));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ tenantId: "shop" }) }));
vi.mock("@/lib/open-whatsapp-chat", () => ({ openWhatsAppChat: openChat }));
vi.mock("@/components/products/supplies/po-actions", () => ({ PoActions: () => null }));
vi.mock("@/lib/repositories/purchase-orders", () => ({ createPurchaseOrder: async () => ({ id: "po", poNumber: "PO-7", totalCost: 0 }), setPurchaseOrderStatus: async () => undefined }));
vi.mock("@/lib/repositories/product-repository", () => ({ productRepository: { rememberSupplier: async () => undefined } }));

import { OrderSection } from "./order-section";

const oil = { id: "oil", name: "Oil", cost: 3000, price: 9000, stock_quantity: 5, reserved_quantity: 0, product_type: "physical" } as Product;
const pulses = pulseMap([{ productId: "oil", variantId: null, sold30: 30, sold90: 90, lastSoldAt: null, lastInAt: null, shelf30: 30, shelf90: 90 }]);

/** The tab around the order: it reads again what is on the way, and something slower. */
function Shop({ onTheWay, slower }: { onTheWay: () => Promise<Map<string, number>>; slower: () => Promise<string> }) {
    const coming = useQuery({ queryKey: ["open-pos-by-supply", "shop", "orders"], queryFn: onTheWay }).data;
    useQuery({ queryKey: ["supplies-open-pos"], queryFn: slower });
    if (!coming) return null;
    return <OrderSection rowsFor={(cover) => buyRows([oil], new Map(), pulses, coming, cover)} products={[oil]} suppliers={new Map()} pulses={pulses} orders={[]} coming={coming} now={0} canSeeCost />;
}

afterEach(cleanup);

it("opens WhatsApp though the saved order already emptied the list it was written on", async () => {
    let answer: (value: string) => void = () => {};
    const onTheWay = vi.fn().mockResolvedValueOnce(new Map()).mockResolvedValue(new Map([["oil", 100]]));
    const slower = vi.fn().mockResolvedValueOnce("").mockImplementation(() => new Promise<string>((done) => (answer = done)));
    render(
        <QueryClientProvider client={new QueryClient()}>
            <Shop onTheWay={onTheWay} slower={slower} />
        </QueryClientProvider>,
    );
    fireEvent.change(await screen.findByLabelText("stockTab.order.supplier"), { target: { value: "Mill" } });
    fireEvent.change(screen.getByLabelText("stockTab.order.phone"), { target: { value: "07701234567" } });
    fireEvent.click(screen.getByTestId("stock-order-send"));
    await waitFor(() => expect(screen.queryByTestId("stock-order-panel")).toBeNull());
    expect(openChat).not.toHaveBeenCalled();
    answer("");
    await waitFor(() => expect(openChat).toHaveBeenCalledWith("07701234567", expect.stringContaining("• Oil × "), expect.anything()));
});
