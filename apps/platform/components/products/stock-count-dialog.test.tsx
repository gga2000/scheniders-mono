/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, within } from "@testing-library/react";
import type { Product, ProductVariant } from "@/types/product";
import { withSizeStock } from "@/lib/products/size-stock";
import { countKey } from "@/lib/products/stock-count";

const { mutateAsync, toastSuccess, toastError } = vi.hoisted(() => ({
    mutateAsync: vi.fn(),
    toastSuccess: vi.fn(),
    toastError: vi.fn(),
}));

vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({
        t: (key: string, arg?: unknown) =>
            arg && typeof arg === "object" ? `${key} ${Object.values(arg as Record<string, unknown>).join(" ")}` : key,
        language: "ar",
    }),
}));

vi.mock("@/hooks/use-products-query", () => ({
    useSetCountedStockMutation: () => ({ mutateAsync }),
}));

vi.mock("@/hooks/use-toast", () => ({
    toast: Object.assign(vi.fn(), { success: toastSuccess, error: toastError }),
}));

import { StockCountDialog } from "./stock-count-dialog";

const product = (over: Partial<Product>, sizes: Partial<ProductVariant>[] = []): Product =>
    withSizeStock({
        price: 10000,
        stock_quantity: 0,
        reserved_quantity: 0,
        open_box_quantity: 0,
        low_stock_threshold: 5,
        is_archived: false,
        is_supply: false,
        is_filler: false,
        ...over,
        variants: sizes.map((s) => ({ product_id: over.id, stock_quantity: 0, reserved_quantity: 0, open_box_quantity: 0, ...s })),
    } as Product);

/** Test shop #100167: two bags and a T-shirt in S, M and L; no open box anywhere. */
const bagShop = () => [
    product({ id: "bag", name: "حقيبة ظهر جلد", stock_quantity: 6 }),
    product({ id: "shirt", name: "تيشيرت قطن أسود" }, [
        { id: "s", name: "S", stock_quantity: 5 },
        { id: "m", name: "M", stock_quantity: 8 },
        { id: "l", name: "L", stock_quantity: 4 },
    ]),
    product({ id: "red", name: "حقيبة يد جلد أحمر", stock_quantity: 9 }),
];

const ok = (n: number) => ({ saved: n, failed: new Map<string, unknown>() });

afterEach(() => {
    cleanup();
    mutateAsync.mockReset();
    toastSuccess.mockReset();
    toastError.mockReset();
});

describe("StockCountDialog", () => {
    it("lists a product sold in sizes with one count per size under it", () => {
        render(<StockCountDialog open onOpenChange={vi.fn()} products={bagShop()} />);

        const shirt = screen.getByTestId("count-sized-product");
        expect(within(shirt).getByText("تيشيرت قطن أسود")).toBeTruthy();
        expect(within(shirt).getByText(/products\.count\.bySize/)).toBeTruthy();
        expect(within(shirt).getByLabelText("products.count.counted: تيشيرت قطن أسود · S")).toBeTruthy();
        expect(within(shirt).getByLabelText("products.count.counted: تيشيرت قطن أسود · M")).toBeTruthy();
        expect(within(shirt).getByLabelText("products.count.counted: تيشيرت قطن أسود · L")).toBeTruthy();
        // Bags and sizes: one box per line, and the shirt's own row is never offered.
        expect(screen.getAllByRole("textbox")).toHaveLength(5);
    });

    it("asks no open-box number in a shop that has none", () => {
        render(<StockCountDialog open onOpenChange={vi.fn()} products={bagShop()} />);

        expect(screen.queryByPlaceholderText("products.count.openBox")).toBeNull();
        expect(screen.queryByText(/products\.count\.openBoxLeft/)).toBeNull();
        expect(screen.getByText("products.count.description")).toBeTruthy();
        expect(screen.getAllByPlaceholderText("products.count.counted")).toHaveLength(5);
    });

    it("saves a size's count to that size and a bag's count to the bag", async () => {
        mutateAsync.mockResolvedValue(ok(2));
        const onOpenChange = vi.fn();
        render(<StockCountDialog open onOpenChange={onOpenChange} products={bagShop()} />);

        fireEvent.change(screen.getByLabelText("products.count.counted: تيشيرت قطن أسود · M"), { target: { value: "7" } });
        fireEvent.change(screen.getByLabelText("products.count.counted: حقيبة ظهر جلد"), { target: { value: "٥" } });
        fireEvent.click(screen.getByRole("button", { name: /products\.count\.save 2/ }));

        await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
        expect(mutateAsync.mock.calls[0][0]).toEqual(
            expect.arrayContaining([
                { productId: "shirt", variantId: "m", pile: "new", counted: 7, notes: "Stock count · M" },
                { productId: "bag", variantId: null, pile: "new", counted: 5, notes: "Stock count" },
            ]),
        );
        expect(mutateAsync.mock.calls[0][0]).toHaveLength(2);
        await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("products.count.saved 2"));
        expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it("counts new and open box on every line, sizes included, when the shop keeps open box", () => {
        const products = [
            ...bagShop(),
            product({ id: "perfume", name: "عطر", stock_quantity: 3, open_box_quantity: 1 }),
        ];
        render(<StockCountDialog open onOpenChange={vi.fn()} products={products} />);

        expect(screen.getByText("products.count.descriptionOpenBox")).toBeTruthy();
        expect(screen.getAllByPlaceholderText("products.count.new")).toHaveLength(6);
        expect(screen.getAllByPlaceholderText("products.count.openBox")).toHaveLength(6);
        expect(screen.getByLabelText("products.count.counted products.count.openBox: تيشيرت قطن أسود · L")).toBeTruthy();
        expect(screen.queryByText("products.count.addOpenBox")).toBeNull();
        // Open box left is said where there is some, not as «0» on every bag.
        expect(screen.getAllByText(/products\.count\.openBoxLeft/).map((n) => n.textContent)).toEqual([
            "products.count.inStock 3 0 · products.count.openBoxLeft 1",
        ]);
    });

    it("lets a shop without open box add the column for this count", async () => {
        mutateAsync.mockResolvedValue(ok(1));
        render(<StockCountDialog open onOpenChange={vi.fn()} products={bagShop()} />);

        fireEvent.click(screen.getByText("products.count.addOpenBox"));
        expect(screen.getAllByPlaceholderText("products.count.openBox")).toHaveLength(5);

        fireEvent.change(screen.getByLabelText("products.count.counted products.count.openBox: حقيبة يد جلد أحمر"), {
            target: { value: "2" },
        });
        fireEvent.click(screen.getByRole("button", { name: /products\.count\.save 1/ }));

        await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
        expect(mutateAsync.mock.calls[0][0]).toEqual([
            { productId: "red", variantId: null, pile: "open_box", counted: 2, notes: "Stock count" },
        ]);
    });

    it("keeps only the counts that did not save, size by size", async () => {
        const failed = new Map<string, unknown>([[countKey({ productId: "shirt", variantId: "l" }, "new"), { code: "42501" }]]);
        mutateAsync.mockResolvedValue({ saved: 1, failed });
        const onOpenChange = vi.fn();
        render(<StockCountDialog open onOpenChange={onOpenChange} products={bagShop()} />);

        const s = screen.getByLabelText("products.count.counted: تيشيرت قطن أسود · S") as HTMLInputElement;
        const l = screen.getByLabelText("products.count.counted: تيشيرت قطن أسود · L") as HTMLInputElement;
        fireEvent.change(s, { target: { value: "5" } });
        fireEvent.change(l, { target: { value: "3" } });
        fireEvent.click(screen.getByRole("button", { name: /products\.count\.save 2/ }));

        await waitFor(() => expect(toastError).toHaveBeenCalledWith("products.count.partial 1 1", "products.errors.notPermitted"));
        expect(s.value).toBe("");
        expect(l.value).toBe("3");
        expect(onOpenChange).not.toHaveBeenCalled();
    });

    it("finds a size by its name under its product", () => {
        render(<StockCountDialog open onOpenChange={vi.fn()} products={bagShop()} />);

        fireEvent.change(screen.getByPlaceholderText("products.count.search"), { target: { value: "تيشيرت l" } });
        expect(screen.getAllByRole("textbox")).toHaveLength(1);
        expect(screen.getByLabelText("products.count.counted: تيشيرت قطن أسود · L")).toBeTruthy();
    });

    it("tells a shop with nothing to count, and a search with no match, apart", () => {
        const { rerender } = render(<StockCountDialog open onOpenChange={vi.fn()} products={[]} />);
        expect(screen.getByText("products.count.nothing")).toBeTruthy();
        expect(screen.queryByText("products.count.addOpenBox")).toBeNull();

        rerender(<StockCountDialog open onOpenChange={vi.fn()} products={bagShop()} />);
        fireEvent.change(screen.getByPlaceholderText("products.count.search"), { target: { value: "ساعة" } });
        expect(screen.getByText("products.count.empty")).toBeTruthy();
    });

    it("drops a typed count when its size is deleted meanwhile", () => {
        const { rerender } = render(<StockCountDialog open onOpenChange={vi.fn()} products={bagShop()} />);
        fireEvent.change(screen.getByLabelText("products.count.counted: تيشيرت قطن أسود · M"), { target: { value: "7" } });
        expect(screen.getByRole("button", { name: /products\.count\.save 1/ })).toBeTruthy();

        const [bag, shirt, red] = bagShop();
        const withoutM = withSizeStock({ ...shirt, variants: (shirt.variants ?? []).filter((v) => v.id !== "m") });
        rerender(<StockCountDialog open onOpenChange={vi.fn()} products={[bag, withoutM, red]} />);
        expect(screen.getByRole("button", { name: /products\.count\.save 0/ })).toHaveProperty("disabled", true);
    });
});
