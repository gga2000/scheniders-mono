// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/providers/language-provider";
import { ProductPicker } from "@/components/orders/product-picker";
import type { Product, ProductVariant } from "@/types/product";

const shop = vi.hoisted(() => ({ products: [] as unknown[], error: null as Error | null, refetch: vi.fn() }));
vi.mock("@/hooks/use-products-crud", () => ({ useProductsCrud: () => ({ products: shop.products, loading: false, pending: false, error: shop.error, refetch: shop.refetch }) }));
vi.mock("@/hooks/use-recent-order-lines", () => ({ useRecentOrderLines: () => ({ data: [] }) }));

const WIDE = window.innerWidth;
beforeAll(() => { window.innerWidth = 390; });
afterAll(() => { window.innerWidth = WIDE; });
afterEach(() => {
    cleanup();
    shop.products = [];
    shop.error = null;
});

const product = (over: Partial<Product> & { id: string; name: string }) => ({
    created_at: "2026-01-01T00:00:00Z", price: 10_000, stock_quantity: 5, reserved_quantity: 0, open_box_quantity: 0, low_stock_threshold: 1,
    is_archived: false, is_supply: false, is_filler: false, status: "active", product_type: "physical", ...over,
}) as Product;
const size = (id: string, name: string, stock: number) => ({ id, name, stock_quantity: stock, reserved_quantity: 0, is_enabled: true, price: 12_000, option_values: { المقاس: name } }) as unknown as ProductVariant;

function open(products: Product[]) {
    shop.products = products;
    const onPick = vi.fn();
    const onClose = vi.fn();
    render(<LanguageProvider><ProductPicker open onClose={onClose} onPick={onPick} /></LanguageProvider>);
    return { onPick, onClose };
}
const rows = () => screen.getAllByTestId("picker-row");
const tap = (name: string | RegExp, within_ = document.body) => fireEvent.click(within(within_).getByRole("button", { name }));

describe("picking products on a phone", () => {
    it("is a sheet of its own; the computer keeps its window", () => {
        open([product({ id: "a", name: "عود" })]);
        expect(screen.getByTestId("phone-product-picker")).toBeTruthy();
        cleanup();
        window.innerWidth = 1280;
        open([product({ id: "a", name: "عود" })]);
        expect(screen.queryByTestId("phone-product-picker")).toBeNull();
        window.innerWidth = 390;
    });

    it("adds one with a tap anywhere on the product, counts up and down in place, and hands everything over at once", () => {
        const { onPick, onClose } = open([product({ id: "a", name: "عود" }), product({ id: "b", name: "ورد", price: 25_000 })]);
        expect(screen.queryByTestId("picker-confirm")).toBeNull();
        tap(/عود/, rows()[0]);
        tap("زيّد العدد", rows()[0]);
        tap(/ورد/, rows()[1]);
        expect(screen.getByTestId("picker-summary").textContent).toContain("45,000");
        // The last one is a bin.
        tap("زيّد العدد", rows()[1]);
        tap("قلّل العدد", rows()[1]);
        expect(within(rows()[1]).getByRole("button", { name: "حذف" })).toBeTruthy();
        fireEvent.click(screen.getByTestId("picker-confirm"));
        expect(onPick).toHaveBeenCalledOnce();
        expect(onPick.mock.calls[0][0]).toMatchObject([{ product_id: "a", quantity: 2, price: 10_000 }, { product_id: "b", quantity: 1, price: 25_000 }]);
        expect(onClose).toHaveBeenCalled();
    });

    it("asks new or opened box only where the shop has opened boxes", () => {
        const { onPick } = open([product({ id: "a", name: "عود" }), product({ id: "b", name: "ورد", open_box_quantity: 3 })]);
        tap(/عود/, rows()[0]);
        expect(within(rows()[0]).queryByRole("group")).toBeNull();
        tap(/ورد/, rows()[1]);
        const [, opened] = within(within(rows()[1]).getByRole("group")).getAllByRole("button");
        expect(opened.textContent).toContain("3");
        fireEvent.click(opened);
        fireEvent.click(screen.getByTestId("picker-confirm"));
        expect(onPick.mock.calls[0][0].map((line: { is_open_box?: boolean }) => line.is_open_box)).toEqual([false, true]);
    });

    it("opens the sizes of a product under it, and says which are gone", () => {
        const { onPick } = open([product({ id: "a", name: "قميص", product_type: "variable", variants: [size("s", "صغير", 4), size("l", "كبير", 0)] } as never)]);
        fireEvent.click(within(screen.getByTestId("picker-variant-product")).getByRole("button"));
        const cell = (name: string) => screen.getAllByTestId("picker-size-cell").find((one) => one.textContent?.includes(name)) as HTMLElement;
        expect(cell("صغير").textContent).toContain("4 متبقي");
        expect(cell("كبير").textContent).toContain("نفد");
        tap(/صغير/, cell("صغير"));
        fireEvent.click(screen.getByTestId("picker-confirm"));
        expect(onPick.mock.calls[0][0]).toMatchObject([{ product_id: "a", variant_id: "s", quantity: 1 }]);
    });

    it("says when a search finds nothing, and lets go of it", () => {
        open([product({ id: "a", name: "عود" })]);
        fireEvent.change(screen.getByRole("textbox"), { target: { value: "زعفران" } });
        expect(screen.getByText("«زعفران»")).toBeTruthy();
        fireEvent.click(screen.getAllByRole("button", { name: "امسح البحث" }).at(-1) as HTMLElement);
        expect(rows()).toHaveLength(1);
    });
});
