// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";

vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (k: string, v?: Record<string, unknown>) => (v ? `${k} ${Object.values(v).join(" ")}` : k), language: "ar" }),
    useTextDir: () => "rtl",
}));

import { NO_CATEGORY } from "@/components/products/advanced-filters";
import { parseFilterParam } from "@/lib/product-filter-param";
import { useCategoryStore } from "@/store/use-category-store";
import { CategoryGaps } from "./category-gaps";

beforeEach(() => useCategoryStore.getState().resetFilters());
afterEach(cleanup);

describe("category gaps", () => {
    it("links to exactly the products with no category", () => {
        const { getByRole } = render(<CategoryGaps uncategorized={3} hidden={0} empty={0} />);
        const url = new URL(getByRole("link").getAttribute("href") ?? "", "https://app.test");
        expect(parseFilterParam(url.searchParams.get("filters") ?? "")?.categoryId).toBe(NO_CATEGORY);
    });

    it("shows the counted categories with every other filter cleared, and all of them on the second tap", () => {
        useCategoryStore.getState().setFilter("scope", "internal");
        const { getByText } = render(<CategoryGaps uncategorized={0} hidden={2} empty={1} />);
        fireEvent.click(getByText("categories.gaps.hidden 2"));
        expect(useCategoryStore.getState().filters).toMatchObject({ gap: "hidden", scope: "all" });
        fireEvent.click(getByText("categories.gaps.hidden 2"));
        expect(useCategoryStore.getState().filters.gap).toBe("all");
    });

    it("says so when there is nothing to fix", () => {
        const { getByTestId } = render(<CategoryGaps uncategorized={0} hidden={0} empty={0} />);
        expect(getByTestId("category-gaps-clear").textContent).toBe("categories.gaps.none");
    });
});
