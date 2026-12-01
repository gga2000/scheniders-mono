/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { translations } from "@/lib/i18n";

vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({
        t: (key: string, vars?: Record<string, string | number>) =>
            Object.entries(vars ?? {}).reduce(
                (text, [slot, value]) => text.replace(`{${slot}}`, String(value)),
                translations.ar[key] ?? key,
            ),
        language: "ar",
    }),
}));

import { InventoryTimeline, type InventoryHistoryFormData } from "./inventory-timeline";

const entry = (over: Partial<InventoryHistoryFormData>): InventoryHistoryFormData => ({
    change_type: "count",
    quantity_change: 2,
    quantity_before: 6,
    quantity_after: 8,
    created_at: "2026-11-29T10:00:00Z",
    ...over,
});

afterEach(cleanup);

describe("InventoryTimeline notes", () => {
    it("shows the notes the app writes in the reader's language, the size counted included", () => {
        render(
            <InventoryTimeline
                entries={[entry({ notes: "Stock count · M" }), entry({ notes: "Product editor" }), entry({ notes: "Stock count" })]}
            />,
        );

        const size = screen.getByText("جرد المخزون · M");
        // An Arabic note holding a Latin size is laid out right to left.
        expect(size.getAttribute("dir")).toBe("auto");
        expect(screen.getByText("صفحة المنتج")).toBeTruthy();
        expect(screen.getByText("جرد المخزون")).toBeTruthy();
        expect(screen.queryByText(/Stock count|Product editor/)).toBeNull();
    });

    it("shows a note someone typed as they typed it", () => {
        render(<InventoryTimeline entries={[entry({ notes: "جرد بعد العيد — via Claude" })]} />);
        expect(screen.getByText("جرد بعد العيد — via Claude")).toBeTruthy();
    });
});
