import { describe, it, expect, vi, beforeEach } from "vitest";
import { createElement, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import type { Product } from "@/lib/supabase";
import { countKey } from "@/lib/products/stock-count";

type CountArgs = { productId: string; variantId?: string | null; counted: number; notes?: string };
const findManyForList = vi.fn<(tenantId: string, ids: string[]) => Promise<Product[]>>();
const setCountedStock = vi.fn<(args: CountArgs) => Promise<number>>();
const setCountedOpenBox = vi.fn<(args: CountArgs) => Promise<number>>();

vi.mock("@/lib/repositories/product-repository", () => ({
    productRepository: {
        findManyForList: (tenantId: string, ids: string[]) => findManyForList(tenantId, ids),
        setCountedStock: (args: CountArgs) => setCountedStock(args),
        setCountedOpenBox: (args: CountArgs) => setCountedOpenBox(args),
    },
}));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({}) }));

import { productKeys, refreshProductRows, useSetCountedStockMutation } from "./use-products-query";

const row = (id: string, stock: number) => ({ id, stock_quantity: stock }) as Product;

let client: QueryClient;
beforeEach(() => {
    findManyForList.mockReset();
    client = new QueryClient();
    client.setQueryData(productKeys.list("t1"), [row("a", 1), row("b", 2), row("c", 3)]);
});

/** How often the whole catalogue was asked for again. */
const fullReads = (invalidate: { mock: { calls: Parameters<QueryClient["invalidateQueries"]>[] } }) =>
    invalidate.mock.calls.filter(([filters]) => String(filters?.queryKey) === String(productKeys.lists())).length;

describe("refreshProductRows", () => {
    it("patches only the edited rows and drops a row that is gone, without a full refetch", async () => {
        const invalidate = vi.spyOn(client, "invalidateQueries");
        findManyForList.mockImplementation(async (_t, ids) => (ids.includes("a") ? [row("a", 9)] : []));

        await refreshProductRows(client, "t1", ["a", "c", "a"]);

        expect(findManyForList).toHaveBeenCalledTimes(1);
        expect(findManyForList).toHaveBeenCalledWith("t1", ["a", "c"]);
        expect(client.getQueryData(productKeys.list("t1"))).toEqual([row("a", 9), row("b", 2)]);
        expect(fullReads(invalidate)).toBe(0);
        // The Stock tab reads what sold and what left from the same change.
        expect(invalidate.mock.calls.map(([f]) => f?.queryKey)).toEqual([["stock-pulse", "t1"], ["stock-exits", "t1"]]);
    });

    it("puts a new product at the top of the list", async () => {
        findManyForList.mockImplementation(async (_t, ids) => ids.map((id) => row(id, 5)));
        await refreshProductRows(client, "t1", ["new"]);
        expect(client.getQueryData<Product[]>(productKeys.list("t1"))?.map((p) => p.id)).toEqual(["new", "a", "b", "c"]);
    });

    it("falls back to one full refetch when the row read fails or there are many rows", async () => {
        const invalidate = vi.spyOn(client, "invalidateQueries").mockResolvedValue();
        findManyForList.mockRejectedValue(new Error("offline"));
        await refreshProductRows(client, "t1", ["a"]);
        expect(fullReads(invalidate)).toBe(1);

        await refreshProductRows(client, "t1", Array.from({ length: 11 }, (_, i) => `p${i}`));
        expect(fullReads(invalidate)).toBe(2);
        expect(findManyForList).toHaveBeenCalledTimes(1);
    });
});

describe("useSetCountedStockMutation", () => {
    const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children);

    it("writes a size's count to that size, each pile through its own call", async () => {
        setCountedStock.mockReset().mockResolvedValue(7);
        setCountedOpenBox.mockReset().mockResolvedValue(1);
        const { result } = renderHook(() => useSetCountedStockMutation(), { wrapper });

        const out = await result.current.mutateAsync([
            { productId: "shirt", variantId: "m", pile: "new", counted: 7, notes: "Stock count · M" },
            { productId: "shirt", variantId: "m", pile: "open_box", counted: 1, notes: "Stock count · M" },
            { productId: "bag", variantId: null, pile: "new", counted: 6, notes: "Stock count" },
        ]);

        expect(out.saved).toBe(3);
        expect(setCountedStock).toHaveBeenCalledWith(expect.objectContaining({ productId: "shirt", variantId: "m", counted: 7 }));
        expect(setCountedStock).toHaveBeenCalledWith(expect.objectContaining({ productId: "bag", variantId: null, counted: 6 }));
        expect(setCountedOpenBox).toHaveBeenCalledWith(expect.objectContaining({ productId: "shirt", variantId: "m", counted: 1 }));
    });

    it("reports each failed size on its own, and goes on with the rest", async () => {
        const denied = { code: "42501" };
        setCountedStock.mockReset().mockImplementation(async (args) => {
            if (args.variantId === "l") throw denied;
            return args.counted;
        });
        const { result } = renderHook(() => useSetCountedStockMutation(), { wrapper });

        const out = await result.current.mutateAsync([
            { productId: "shirt", variantId: "s", pile: "new", counted: 5 },
            { productId: "shirt", variantId: "l", pile: "new", counted: 3 },
            { productId: "shirt", variantId: "m", pile: "new", counted: 8 },
        ]);

        expect(out.saved).toBe(2);
        expect([...out.failed.keys()]).toEqual([countKey({ productId: "shirt", variantId: "l" }, "new")]);
        expect(out.failed.get(countKey({ productId: "shirt", variantId: "l" }, "new"))).toBe(denied);
        expect(setCountedStock).toHaveBeenCalledTimes(3);
    });
});
