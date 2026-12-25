// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import type { Product } from "@/lib/supabase";

vi.mock("@/lib/report-error", () => ({ reportError: vi.fn() }));
vi.mock("@/hooks/use-toast", () => ({ toast: { error: vi.fn() } }));
vi.mock("@/components/providers/language-provider", () => ({ useLanguage: () => ({ t: (key: string) => key }) }));
vi.mock("./bulk-actions-bar", () => ({ BulkActionsBar: ({ selectedCount }: { selectedCount: number }) => <div data-testid="bar">{selectedCount}</div> }));
vi.mock("./category-combobox", () => ({ CategoryCombobox: ({ open }: { open?: boolean }) => <div data-testid="categories">{String(open)}</div> }));
vi.mock("./product-delete-dialog", () => ({ ProductDeleteDialog: ({ products }: { products: { id: string }[] }) => <div data-testid="delete">{products.length}</div> }));
vi.mock("./stock-count-dialog", () => ({ StockCountDialog: ({ open }: { open: boolean }) => <div data-testid="count">{String(open)}</div> }));

import { CardCategoryPicker, ProductsBulkBar, ProductsDeleteDialog, ProductsStockCount } from "./products-parts";

const nothing = () => undefined;
const settle = () => act(async () => { await vi.dynamicImportSettled(); });

afterEach(cleanup);

describe("what the products page opens on a tap", () => {
    it("the bar comes with the first tick, and stays for its undo when the ticks are gone", async () => {
        const view = (selectedCount: number) => <ProductsBulkBar selectedCount={selectedCount} onArchive={nothing} onExport={nothing} onClearSelection={nothing} />;
        const { rerender } = render(view(0));
        await settle();
        expect(screen.queryByTestId("bar")).toBeNull();
        rerender(view(2));
        await settle();
        expect(screen.getByTestId("bar").textContent).toBe("2");
        rerender(view(0));
        expect(screen.getByTestId("bar").textContent).toBe("0");
    });

    it("the delete window comes with its first product", async () => {
        const view = (products: Product[]) => <ProductsDeleteDialog products={products} onOpenChange={nothing} onArchive={nothing} onDelete={nothing} />;
        const { rerender } = render(view([]));
        await settle();
        expect(screen.queryByTestId("delete")).toBeNull();
        rerender(view([{ id: "a", name: "عطر" } as Product]));
        await settle();
        expect(screen.getByTestId("delete").textContent).toBe("1");
    });

    it("the stock count window comes when it is opened", async () => {
        const view = (open: boolean) => <ProductsStockCount open={open} onOpenChange={nothing} products={[]} />;
        const { rerender } = render(view(false));
        await settle();
        expect(screen.queryByTestId("count")).toBeNull();
        rerender(view(true));
        await settle();
        expect(screen.getByTestId("count").textContent).toBe("true");
    });

    it("a card's categories show that they are coming, then come", async () => {
        const { container } = render(<CardCategoryPicker value={null} onChange={nothing} open />);
        expect(container.querySelector("[aria-busy=true]")).toBeTruthy();
        await settle();
        expect(screen.getByTestId("categories").textContent).toBe("true");
        expect(container.querySelector("[aria-busy=true]")).toBeNull();
    });
});
