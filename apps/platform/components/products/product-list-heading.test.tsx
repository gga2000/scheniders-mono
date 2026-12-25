// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";

const state = vi.hoisted(() => ({ can: true }));
vi.mock("@/hooks/use-permission", () => ({ usePermission: () => ({ can: () => state.can }) }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k, language: "ar" }) }));

import { useProductStore } from "@/store/use-product-store";
import { ProductListHeading } from "./product-list-heading";

const order = () => {
    const { sortBy, sortReversed } = useProductStore.getState();
    return `${sortBy}${sortReversed ? " reversed" : ""}`;
};

beforeEach(() => {
    state.can = true;
    useProductStore.setState({ sortBy: "sales", sortReversed: false });
});
afterEach(cleanup);

describe("products list heading", () => {
    it("sorts by the column tapped, and turns it around on the second tap", () => {
        const { getByText } = render(<ProductListHeading draggable={false} stickyTop={0} />);
        fireEvent.click(getByText("products.price"));
        expect(order()).toBe("price");
        fireEvent.click(getByText("products.price"));
        expect(order()).toBe("price reversed");
        fireEvent.click(getByText("products.revenue"));
        expect(order()).toBe("revenue");
    });

    it("uses the toolbar's own most and least stock orders", () => {
        const { getByText } = render(<ProductListHeading draggable={false} stickyTop={0} />);
        fireEvent.click(getByText("products.list.stock"));
        expect(order()).toBe("stock");
        fireEvent.click(getByText("products.list.stock"));
        expect(order()).toBe("lowStock");
        fireEvent.click(getByText("products.list.stock"));
        expect(order()).toBe("stock");
    });

    it("has no margin column for someone who can't see cost", () => {
        state.can = false;
        const { queryByText } = render(<ProductListHeading draggable={false} stickyTop={0} />);
        expect(queryByText("products.list.margin")).toBeNull();
    });
});
