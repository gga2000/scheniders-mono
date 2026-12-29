/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { PageId } from "@scheniders/shared";
import type { CanvasSubject } from "@/lib/editor-shell-utils";

const resources = vi.hoisted(() => ({ products: [] as object[], categories: [] as object[] }));
vi.mock("@/hooks/use-builder-resources", () => ({
    useBuilderProducts: () => ({ data: resources.products }),
    useBuilderCategories: () => ({ data: resources.categories }),
}));

import { CanvasSubjectPicker } from "./canvas-subject";

const product = (id: string, name: string, is_visible = true) => ({ id, name, slug: id, image_url: null, price: 1000, is_visible });
const category = (slug: string, name: string, in_store = true) => ({ id: `id-${slug}`, name, slug, image_url: null, in_store });

afterEach(() => {
    cleanup();
    resources.products = [];
    resources.categories = [];
});

function setup(page: PageId, value: CanvasSubject = {}) {
    const onChange = vi.fn();
    render(<CanvasSubjectPicker page={page} value={value} onChange={onChange} />);
    return { onChange };
}
const pill = () => screen.queryByTestId("canvas-subject-open");

describe("picking what the canvas shows", () => {
    it("lists the products shoppers can open, and shows the page with the one pressed", () => {
        resources.products = [product("p1", "ثلاجة"), product("p2", "غسالة"), product("p3", "طباخ مخفي", false)];
        const { onChange } = setup("product");
        fireEvent.click(pill()!);
        expect(screen.queryByText("طباخ مخفي")).toBeNull();
        fireEvent.click(screen.getByText("غسالة"));
        expect(onChange).toHaveBeenCalledWith({ product: "p2" });
    });

    it("names the chosen product in the pill", () => {
        resources.products = [product("p1", "ثلاجة"), product("p2", "غسالة")];
        setup("product", { product: "p2" });
        expect(pill()!.textContent).toContain("غسالة");
    });

    it("offers the whole store first on the category page, and leaves out categories shoppers can't open", () => {
        resources.categories = [category("fridges", "ثلاجات"), category("old", "قديم", false)];
        const { onChange } = setup("category", { product: "p1" });
        fireEvent.click(pill()!);
        expect(screen.queryByText("قديم")).toBeNull();
        const rows = screen.getAllByRole("listitem");
        expect(rows).toHaveLength(2);
        fireEvent.click(rows[0].querySelector("button")!);
        // The product page keeps its own choice.
        expect(onChange).toHaveBeenCalledWith({ product: "p1", category: "" });
    });

    it("stays away when there is nothing to choose between", () => {
        resources.products = [product("p1", "ثلاجة")];
        setup("product");
        expect(pill()).toBeNull();
        cleanup();
        setup("category");
        expect(pill()).toBeNull();
        cleanup();
        resources.products = [product("p1", "ثلاجة"), product("p2", "غسالة")];
        setup("home");
        expect(pill()).toBeNull();
    });
});
