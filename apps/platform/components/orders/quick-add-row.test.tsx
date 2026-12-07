/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { Product, ProductVariant } from "@/types/product";
import type { OrderItem } from "@/types/order";
import type { RecentSaleLine } from "@/lib/product-recent-sales";

vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({
        t: (key: string, vars?: unknown) =>
            vars && typeof vars === "object" ? `${key}(${Object.values(vars).join(",")})` : key,
        language: "ar",
    }),
    useTextDir: () => "rtl",
}));

const products: Product[] = [];
vi.mock("@/hooks/use-products-crud", () => ({
    useProductsCrud: () => ({ products, loading: false }),
}));

let recentLines: RecentSaleLine[] | undefined;
vi.mock("@/hooks/use-recent-order-lines", () => ({
    useRecentOrderLines: () => ({ data: recentLines }),
}));

import { QuickAddRow } from "./quick-add-row";

function makeProduct(over: Partial<Product> & { id: string; name: string }): Product {
    return {
        created_at: "2026-01-01T00:00:00Z",
        price: 10000,
        stock_quantity: 5,
        reserved_quantity: 0,
        open_box_quantity: 0,
        is_archived: false,
        is_supply: false,
        is_filler: false,
        status: "active",
        product_type: "physical",
        ...over,
    } as Product;
}

const ENVOY = makeProduct({ id: "env", name: "عطر انفوي بلو الفاخر", short_name: "انفوي", price: 24000 });
const FUSION = makeProduct({ id: "fus", name: "عطر فيوجن", short_name: "فيوجن", price: 36750 });
const QUIET = makeProduct({ id: "quiet", name: "عطر ما ينباع" });

function show(items: OrderItem[] = [], props: Partial<Parameters<typeof QuickAddRow>[0]> = {}) {
    const onAdd = vi.fn();
    const onQuantity = vi.fn();
    const onBrowse = vi.fn();
    const view = render(<QuickAddRow items={items} onAdd={onAdd} onQuantity={onQuantity} onBrowse={onBrowse} {...props} />);
    return { onAdd, onQuantity, onBrowse, ...view };
}

const chips = () => screen.queryAllByTestId("quick-add");

afterEach(() => {
    cleanup();
    products.length = 0;
    recentLines = undefined;
});

describe("QuickAddRow", () => {
    it("offers what sold in the last 30 days, most sold first, and nothing that did not sell", () => {
        products.push(ENVOY, FUSION, QUIET);
        recentLines = [{ product_id: "env", quantity: 2 }, { product_id: "fus", quantity: 9 }];
        show();
        expect(chips().map((chip) => chip.getAttribute("aria-label"))).toEqual(["orders.quickAdd.add(فيوجن)", "orders.quickAdd.add(انفوي)"]);
    });

    it("offers four at most, and never filler, supplies or archived products", () => {
        const many = ["a", "b", "c", "d", "e"].map((id, index) => makeProduct({ id, name: `منتج ${id}`, price: 1000 + index }));
        products.push(...many, makeProduct({ id: "fill", name: "حشوة", is_filler: true }), makeProduct({ id: "old", name: "قديم", is_archived: true }));
        recentLines = [...many.map((product, index) => ({ product_id: product.id, quantity: 10 - index })), { product_id: "fill", quantity: 99 }, { product_id: "old", quantity: 99 }];
        show();
        expect(chips().map((chip) => chip.getAttribute("title"))).toEqual(["منتج a", "منتج b", "منتج c", "منتج d"]);
    });

    it("adds one new-box unit, under the product's short name, in one press", () => {
        products.push(ENVOY);
        recentLines = [{ product_id: "env", quantity: 3 }];
        const { onAdd, onQuantity } = show();
        fireEvent.click(chips()[0]);
        expect(onAdd).toHaveBeenCalledWith(expect.objectContaining({ product_id: "env", name: "انفوي", price: 24000, quantity: 1, is_open_box: false }));
        expect(onQuantity).not.toHaveBeenCalled();
    });

    it("a second press makes it one more of the same line, and the chip says how many the order holds", () => {
        products.push(ENVOY);
        recentLines = [{ product_id: "env", quantity: 3 }];
        const { onAdd, onQuantity } = show([{ product_id: "env", name: "انفوي", price: 24000, quantity: 2 }]);
        expect(chips()[0].getAttribute("data-in-order")).toBe("2");
        expect(chips()[0].textContent).toContain("×2");
        fireEvent.click(chips()[0]);
        expect(onQuantity).toHaveBeenCalledWith(0, 3);
        expect(onAdd).not.toHaveBeenCalled();
    });

    it("leaves an open-box line alone: a new unit gets its own line", () => {
        products.push(ENVOY);
        recentLines = [{ product_id: "env", quantity: 3 }];
        const { onAdd, onQuantity } = show([{ product_id: "env", name: "انفوي", price: 24000, quantity: 1, is_open_box: true }]);
        fireEvent.click(chips()[0]);
        expect(onAdd).toHaveBeenCalledTimes(1);
        expect(onQuantity).not.toHaveBeenCalled();
    });

    it("opens the list for a product sold in sizes, where the size is chosen", () => {
        const shirt = makeProduct({ id: "shirt", name: "قميص", variants: [{ id: "v1", name: "M", is_enabled: true } as ProductVariant] });
        products.push(shirt);
        recentLines = [{ product_id: "shirt", quantity: 4 }];
        const { onAdd, onBrowse } = show();
        fireEvent.click(chips()[0]);
        expect(onBrowse).toHaveBeenCalledTimes(1);
        expect(onAdd).not.toHaveBeenCalled();
    });

    it("shows nothing for a shop with no recent sales, or before the sales are known", () => {
        products.push(QUIET);
        recentLines = [];
        const { container, rerender, onAdd, onQuantity, onBrowse } = show();
        expect(container.firstChild).toBeNull();
        recentLines = undefined;
        rerender(<QuickAddRow items={[]} onAdd={onAdd} onQuantity={onQuantity} onBrowse={onBrowse} />);
        expect(container.firstChild).toBeNull();
    });
});
