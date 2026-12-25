// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import type { Product } from "@/lib/supabase";

const state = vi.hoisted(() => ({ can: true, save: vi.fn() }));
vi.mock("@/hooks/use-permission", () => ({ usePermission: () => ({ can: () => state.can }) }));
vi.mock("@/hooks/use-toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/hooks/use-products-query", () => ({ useUpdateProductMutation: () => ({ mutateAsync: state.save, isPending: false }) }));
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (k: string, v?: Record<string, unknown>) => (v ? `${k} ${Object.values(v).join(" ")}` : k), language: "ar" }),
}));

import { MissingCostRow } from "./missing-cost-row";

const product = (id: string, over: Partial<Product> = {}): Product =>
    ({ id, name: id, price: 20_000, updated_at: "2026-12-24T10:00:00Z", total_revenue: 0, ...over }) as Product;

beforeEach(() => {
    state.can = true;
    state.save.mockReset();
    state.save.mockResolvedValue({ updatedAt: null });
});
afterEach(cleanup);

describe("products with no cost", () => {
    it("saves the typed cost against the copy on screen, and shows the margin it gives", async () => {
        const { getByLabelText, getByTestId } = render(<MissingCostRow products={[product("envoy")]} onViewDetails={vi.fn()} />);
        fireEvent.change(getByLabelText("products.views.heatmap.costFor envoy"), { target: { value: "12,000" } });
        expect(getByTestId("missing-cost-envoy").textContent).toContain("40%");
        fireEvent.submit(getByTestId("missing-cost-envoy"));
        await waitFor(() =>
            expect(state.save).toHaveBeenCalledWith({ id: "envoy", data: { cost: 12_000 }, expectedUpdatedAt: "2026-12-24T10:00:00Z" }),
        );
    });

    it("does not save an empty or zero cost", () => {
        const { getByLabelText, getByTestId } = render(<MissingCostRow products={[product("envoy")]} onViewDetails={vi.fn()} />);
        fireEvent.submit(getByTestId("missing-cost-envoy"));
        fireEvent.change(getByLabelText("products.views.heatmap.costFor envoy"), { target: { value: "0" } });
        fireEvent.submit(getByTestId("missing-cost-envoy"));
        expect(state.save).not.toHaveBeenCalled();
    });

    it("sends a product sold by the kilo to its page", () => {
        const open = vi.fn();
        const rice = product("rice", { sell_unit: "kg" } as Partial<Product>);
        const { getByText, queryByRole } = render(<MissingCostRow products={[rice]} onViewDetails={open} />);
        expect(queryByRole("textbox")).toBeNull();
        fireEvent.click(getByText("products.views.heatmap.costOnPage"));
        expect(open).toHaveBeenCalledWith(rice);
    });

    it("shows the best earners first and folds the rest", () => {
        const many = ["a", "b", "c", "d", "e", "f"].map((id, i) => product(id, { total_revenue: i * 1_000 }));
        const { container, getByText } = render(<MissingCostRow products={many} onViewDetails={vi.fn()} />);
        const shown = () => [...container.querySelectorAll("form")].map((f) => f.dataset.testid);
        expect(shown()).toEqual(["f", "e", "d", "c"].map((id) => `missing-cost-${id}`));
        fireEvent.click(getByText("products.views.heatmap.showRest 2"));
        expect(shown()).toHaveLength(6);
    });
});
