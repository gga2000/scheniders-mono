/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { SectionInstance } from "@scheniders/shared";
import { EditorPreviewProvider } from "@/lib/editor-preview-context";
import { resolveFieldLabel } from "@/lib/section-field-meta";
import { getManifestEntry, sectionCategoryLabel } from "@/lib/sections-manifest";
import { SectionListPanel } from "./section-list-panel";

vi.mock("@/hooks/use-plan-feature", () => ({
    usePlanFeature: () => ({ allowed: true, needs: "growth", plan: "growth" }),
}));

afterEach(cleanup);

const compare: SectionInstance = {
    id: "compare",
    type: "spec_compare",
    enabled: true,
    base: getManifestEntry("spec_compare")?.defaultProps as Record<string, unknown>,
};

/** The section list with this section open, over a canvas that drew it `height` px high. */
function editorWith(section: SectionInstance, height: number, onProductPage = false) {
    render(
        <QueryClientProvider client={new QueryClient()}>
            <EditorPreviewProvider
                sections={[section]}
                onProductPage={onProductPage}
                rects={[{ section_id: section.id, rect: { top: 0, left: 0, width: 390, height } }]}
            >
                <SectionListPanel
                    pageId={onProductPage ? "product" : "home"}
                    pageLabel="Page"
                    sections={[section]}
                    onChange={() => {}}
                    onAdd={() => {}}
                    expandedSectionId={section.id}
                    activeLocale="ar"
                />
            </EditorPreviewProvider>
        </QueryClientProvider>,
    );
    return { row: screen.getByTestId(`section-row-${section.id}-category`), note: screen.queryByTestId("section-not-showing-note") };
}

describe("a section the store leaves out", () => {
    it("says so on its row and above its settings, with what it needs and where", () => {
        const { row, note } = editorWith(compare, 0);
        expect(row.textContent).toBe("ما مبين بالمتجر");
        expect(note?.dataset.todo).toBe("true");
        expect(note?.textContent).toContain(getManifestEntry("spec_compare")?.showsWhen?.ar);
        expect(screen.getByTestId("section-not-showing-open").getAttribute("href")).toBe("/products");
    });

    it("says nothing when the section is there", () => {
        const { row, note } = editorWith(compare, 640);
        expect(row.textContent).toBe(sectionCategoryLabel("products", "ar"));
        expect(note).toBeNull();
    });

    it("explains without a warning when only this product has nothing for it", () => {
        const { row, note } = editorWith({ id: "options", type: "pdp_variants", enabled: true, base: getManifestEntry("pdp_variants")?.defaultProps as Record<string, unknown> }, 0, true);
        expect(row.textContent).toBe(sectionCategoryLabel("page", "ar"));
        expect(note?.dataset.todo).toBe("false");
        expect(note?.textContent).toContain("هذا القسم ما يظهر بهذا المنتج");
    });

    it("names the setting that keeps it out", () => {
        const { note } = editorWith({ ...compare, base: { ...compare.base, product_ids: "all" } }, 0);
        expect(note?.textContent).toContain(`باقيله: ${resolveFieldLabel("spec_compare", "product_ids", "ar")}.`);
    });
});
