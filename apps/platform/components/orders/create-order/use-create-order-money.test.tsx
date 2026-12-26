// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { OrderItem } from "@/types/order";

vi.mock("@tanstack/react-query", async (orig) => ({
    ...(await orig<typeof import("@tanstack/react-query")>()),
    useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ session: null }) }));
vi.mock("@/hooks/use-products-crud", () => ({ useProductsCrud: () => ({ products: [] }) }));
vi.mock("@/hooks/use-store-shipping", () => ({ useStoreShipping: () => ({ data: null }) }));
vi.mock("@/hooks/use-adds-delivery", () => ({ useAddsDelivery: () => ({ known: true, adds: true, canChange: true, setAdds: vi.fn() }) }));
vi.mock("@/hooks/use-live-offers", () => ({ useLiveOffers: () => ({ live: undefined, isError: false }) }));
vi.mock("@/hooks/use-floor-prices", () => ({ useLineFloors: (lines: readonly unknown[]) => lines.map(() => null) }));
vi.mock("@/hooks/use-customer-credit", () => ({ useCreditCard: () => ({ data: undefined }) }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key, language: "ar" }) }));
vi.mock("@/hooks/use-order-drafts", () => ({
    useOrderDrafts: () => ({ data: [] }),
    useOrderDraftActions: () => ({ save: async () => undefined, remove: async () => undefined }),
}));
vi.mock("@/app/actions/orders", () => ({ checkOrderLimitsAction: vi.fn(async () => ({ allowed: true })) }));

import { useCreateOrderModel } from "./use-create-order-model";
import { useCreateOrderMoney } from "./use-create-order-money";

afterEach(cleanup);

const perfume: OrderItem = { product_id: "p1", name: "عطر", price: 20_000, quantity: 2 };
const candle = { product_id: "p2", name: "شمعة", price: 10_000, quantity: 1, is_open_box: false };

function order(items: OrderItem[] = [perfume]) {
    // The same objects on every draw, as a page gives them: a new one starts the form over.
    const props = { open: true, onClose: vi.fn(), onCreate: vi.fn(async () => ({ success: true })), initialData: { items } };
    const { result } = renderHook(() => {
        const m = useCreateOrderModel(props);
        return { m, money: useCreateOrderMoney(m) };
    });
    return {
        now: () => result.current,
        run: (step: (now: typeof result.current) => void) => act(() => step(result.current)),
    };
}

describe("a New order's money", () => {
    it("keeps a percent a percent: more of a line, a new price, picks from the list and a line out all move it", () => {
        const { now, run } = order();
        run(({ money }) => money.applyRule({ kind: "percent", percent: 10 }));
        expect(now().m.discount).toBe(4_000);
        run(({ money }) => money.setQuantity(0, 3));
        expect(now().m.discount).toBe(6_000);
        run(({ money }) => money.setPrice(0, 30_000));
        expect(now().m.discount).toBe(9_000);
        run(({ money }) => money.addLines([candle, { ...candle, product_id: "p3" }]));
        expect(now().m.subtotal).toBe(110_000);
        expect(now().m.discount).toBe(11_000);
        run(({ money }) => money.removeLine(0));
        expect(now().m.discount).toBe(2_000);
        expect(now().money.rule).toEqual({ kind: "percent", percent: 10 });
    });

    it("counts a pick that joins a line already there once", () => {
        const { now, run } = order([{ ...candle }]);
        run(({ money }) => money.applyRule({ kind: "percent", percent: 50 }));
        run(({ money }) => money.addLines([candle]));
        expect(now().m.formData.items).toMatchObject([{ product_id: "p2", quantity: 2 }]);
        expect(now().m.discount).toBe(10_000);
    });

    it("leaves a fixed discount as it was typed", () => {
        const { now, run } = order();
        run(({ money }) => money.applyRule({ kind: "amount", amount: 3_000 }));
        run(({ money }) => money.setQuantity(0, 5));
        expect(now().m.discount).toBe(3_000);
    });

    it("reads a lower total as a discount, and a higher one as higher prices with the discount gone", () => {
        const { now, run } = order();
        run(({ money }) => money.setOrderTotal(35_000));
        expect(now().m.discount).toBe(5_000);
        expect(now().m.total).toBe(35_000);
        run(({ money }) => money.setOrderTotal(50_000));
        expect(now().m.discount).toBe(0);
        expect(now().m.formData.items[0].price).toBe(25_000);
        expect(now().m.total).toBe(50_000);
    });
});
