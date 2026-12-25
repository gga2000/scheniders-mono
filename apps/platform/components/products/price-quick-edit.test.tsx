import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { Product } from "@/lib/supabase";

const mutateAsync = vi.fn();

vi.mock("@/hooks/use-products-query", () => ({
    useChangePriceMutation: () => ({ mutateAsync, isPending: false }),
}));
vi.mock("@/hooks/use-toast", () => ({
    toast: { success: vi.fn(), error: vi.fn() },
}));

import { PriceQuickEdit } from "./price-quick-edit";

const product = {
    id: "p1",
    name: "Oud",
    price: 25000,
} as Product;

beforeEach(() => {
    mutateAsync.mockResolvedValue(undefined);
});
afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe("PriceQuickEdit", () => {
    it("saves against the price on the screen", async () => {
        const onClose = vi.fn();
        render(<PriceQuickEdit product={product} onClose={onClose} />);
        fireEvent.change(screen.getByRole("textbox"), { target: { value: "30,000" } });
        fireEvent.submit(screen.getByRole("textbox").closest("form") as HTMLFormElement);

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mutateAsync).toHaveBeenCalledWith({ id: "p1", from: 25000, price: 30000, clearCompareAt: false, withSizes: false });
    });

    it("moves the sizes that share the price", async () => {
        const onClose = vi.fn();
        const shirt = { ...product, variants: [{ id: "s", price: 25000 }, { id: "m", price: null }] } as Product;
        render(<PriceQuickEdit product={shirt} onClose={onClose} />);
        fireEvent.change(screen.getByRole("textbox"), { target: { value: "30000" } });
        fireEvent.submit(screen.getByRole("textbox").closest("form") as HTMLFormElement);

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mutateAsync).toHaveBeenCalledWith(expect.objectContaining({ price: 30000, withSizes: true }));
    });

    it("does not write when the price is unchanged", async () => {
        const onClose = vi.fn();
        render(<PriceQuickEdit product={product} onClose={onClose} />);
        fireEvent.submit(screen.getByRole("textbox").closest("form") as HTMLFormElement);

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mutateAsync).not.toHaveBeenCalled();
    });

    it("keeps save disabled for zero or non-numbers, and warns below cost", () => {
        render(<PriceQuickEdit product={product} cost={20000} onClose={vi.fn()} />);
        const input = screen.getByRole("textbox");
        const save = screen.getByRole("button", { name: "products.priceEdit.save" });

        fireEvent.change(input, { target: { value: "0" } });
        expect((save as HTMLButtonElement).disabled).toBe(true);
        fireEvent.change(input, { target: { value: "abc" } });
        expect((save as HTMLButtonElement).disabled).toBe(true);

        fireEvent.change(input, { target: { value: "15000" } });
        expect((save as HTMLButtonElement).disabled).toBe(false);
        expect(screen.queryByText("products.priceEdit.belowCost")).not.toBeNull();
    });

    it("clears a compare-at price that the new price reaches or passes", async () => {
        const onClose = vi.fn();
        const withCompare = { ...product, compare_at_price: 28000 } as Product;
        render(<PriceQuickEdit product={withCompare} onClose={onClose} />);
        fireEvent.change(screen.getByRole("textbox"), { target: { value: "30000" } });
        fireEvent.submit(screen.getByRole("textbox").closest("form") as HTMLFormElement);

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mutateAsync).toHaveBeenCalledWith(
            expect.objectContaining({ price: 30000, clearCompareAt: true }),
        );
    });

    it("keeps a compare-at price that is still above the new price", async () => {
        const onClose = vi.fn();
        const withCompare = { ...product, compare_at_price: 40000 } as Product;
        render(<PriceQuickEdit product={withCompare} onClose={onClose} />);
        fireEvent.change(screen.getByRole("textbox"), { target: { value: "30000" } });
        fireEvent.submit(screen.getByRole("textbox").closest("form") as HTMLFormElement);

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mutateAsync).toHaveBeenCalledWith(expect.objectContaining({ price: 30000, clearCompareAt: false }));
    });
});
