// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { EMPTY_ADVANCED_FILTERS } from "@/components/products/advanced-filters";
import { productFilterHref } from "@/lib/product-filter-param";
import { useLinkedProductSearch } from "./use-linked-product-search";

const params = (query: string) => new URLSearchParams(query);

describe("useLinkedProductSearch", () => {
    it("applies the link's search, with no filter left on", () => {
        const apply = vi.fn();
        renderHook(() => useLinkedProductSearch(params("search=Envoy"), apply));
        expect(apply).toHaveBeenCalledTimes(1);
        expect(apply).toHaveBeenCalledWith("Envoy", null);
    });

    it("keeps the filters the link itself carries: an archived product is only listed with them", () => {
        const apply = vi.fn();
        const href = `${productFilterHref({ showArchived: true })}&search=${encodeURIComponent("عطر قديم")}`;
        renderHook(() => useLinkedProductSearch(params(href.split("?")[1]), apply));
        expect(apply).toHaveBeenCalledWith("عطر قديم", { ...EMPTY_ADVANCED_FILTERS, showArchived: true });
    });

    it("leaves the page alone without a link, and applies the same link again once it was dropped from the address", () => {
        const apply = vi.fn();
        const { rerender } = renderHook(({ query }) => useLinkedProductSearch(params(query), apply), { initialProps: { query: "tab=products" } });
        expect(apply).not.toHaveBeenCalled();

        rerender({ query: "search=Envoy" });
        rerender({ query: "search=Envoy" });
        expect(apply).toHaveBeenCalledTimes(1);

        // The page drops the parameter; the merchant clears the box and follows the link again.
        rerender({ query: "" });
        rerender({ query: "search=Envoy" });
        expect(apply).toHaveBeenCalledTimes(2);
    });
});
