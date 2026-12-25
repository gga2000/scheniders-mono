/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";

import { PageTemplateEmptyState } from "./page-template-empty-state";
import { PAGE_TEMPLATES } from "@/lib/page-templates";

// Plans phase 2: these tests run on a plan that opens every store tool.
vi.mock("@/hooks/use-plan-feature", () => ({
    usePlanFeature: () => ({ allowed: true, needs: "growth", plan: "growth" }),
}));

afterEach(() => cleanup());

describe("PageTemplateEmptyState", () => {
    it("offers every page template by its name and sections, in the editor's language", () => {
        render(
            <PageTemplateEmptyState
                currentSectionCount={0}
                onApply={() => {}}
                onStartBlank={() => {}}
                activeLocale="ar"
            />,
        );
        for (const tpl of PAGE_TEMPLATES) {
            const card = screen.getByTestId(`page-template-empty-state-card-${tpl.id}`);
            expect(card.textContent).toContain(tpl.name_i18n.ar);
            expect(card.textContent).not.toMatch(/[A-Za-z]/);
        }
        const sale = screen.getByTestId("page-template-empty-state-card-sale_page");
        expect(sale.textContent).toContain("4 أقسام");
        expect(sale.textContent).toContain("شريط الثقة");
        fireEvent.click(sale);
        expect(screen.getByTestId("page-template-empty-state-confirm").textContent).not.toMatch(/[A-Za-z]/);
        // 5 curated templates ship.
        expect(PAGE_TEMPLATES.length).toBe(5);
    });

    it("opens a confirm overlay when a card is picked, then applies on confirm", () => {
        const onApply = vi.fn();
        render(
            <PageTemplateEmptyState
                currentSectionCount={0}
                onApply={onApply}
                onStartBlank={() => {}}
            />,
        );
        // Pick the sale-page card.
        fireEvent.click(screen.getByTestId("page-template-empty-state-card-sale_page"));
        // Confirm overlay opens.
        expect(screen.getByTestId("page-template-empty-state-confirm")).toBeTruthy();
        // Confirm.
        fireEvent.click(screen.getByTestId("page-template-empty-state-confirm-apply"));
        expect(onApply).toHaveBeenCalledTimes(1);
        const sections = onApply.mock.calls[0][0] as Array<{
            id: string;
            type: string;
        }>;
        expect(Array.isArray(sections)).toBe(true);
        expect(sections.length).toBeGreaterThan(0);
        // Every applied section gets a fresh non-placeholder id.
        for (const s of sections) {
            expect(s.id).not.toMatch(/^__template-/);
        }
    });

    it("shows the replace warning when the page is defensively non-empty", () => {
        render(
            <PageTemplateEmptyState
                currentSectionCount={3}
                onApply={() => {}}
                onStartBlank={() => {}}
            />,
        );
        fireEvent.click(screen.getByTestId("page-template-empty-state-card-sale_page"));
        expect(
            screen.getByTestId("page-template-empty-state-confirm-warning"),
        ).toBeTruthy();
    });

    it("fires onStartBlank when the merchant clicks 'Or start blank ↓'", () => {
        const onStartBlank = vi.fn();
        render(
            <PageTemplateEmptyState
                currentSectionCount={0}
                onApply={() => {}}
                onStartBlank={onStartBlank}
            />,
        );
        fireEvent.click(
            screen.getByTestId("page-template-empty-state-start-blank"),
        );
        expect(onStartBlank).toHaveBeenCalledTimes(1);
    });
});
