/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import type { SectionInstance } from "@scheniders/shared";
import { SectionListPanel } from "./section-list-panel";
import { toast } from "@/hooks/use-toast";

// Plans phase 2: these tests run on a plan that opens every store tool.
vi.mock("@/hooks/use-plan-feature", () => ({
    usePlanFeature: () => ({ allowed: true, needs: "growth", plan: "growth" }),
}));

// Delete is optimistic + undoable via a toast (no native confirm), so we
// mock the toast hook to inspect the undo action it exposes.
vi.mock("@/hooks/use-toast", () => ({
    toast: vi.fn(),
    useToast: () => ({ toast: vi.fn(), dismiss: vi.fn(), toasts: [] }),
}));

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

/* ─────────────────────────────────────────────────────────────────── */
/* Fixtures                                                              */
/* ─────────────────────────────────────────────────────────────────── */

function makeSection(
    overrides: Partial<SectionInstance> & { id: string; type: string },
): SectionInstance {
    return {
        id: overrides.id,
        type: overrides.type,
        enabled: overrides.enabled ?? true,
        base: overrides.base ?? {},
        label: overrides.label,
        variants: overrides.variants,
    };
}

const THREE_SECTIONS: SectionInstance[] = [
    makeSection({ id: "sec-1", type: "hero_image" }),
    makeSection({ id: "sec-2", type: "trust_strip" }),
    makeSection({ id: "sec-3", type: "product_grid" }),
];

/* ─────────────────────────────────────────────────────────────────── */
/* Tests                                                                */
/* ─────────────────────────────────────────────────────────────────── */

describe("SectionListPanel", () => {
    it("shows the empty state when there are 0 sections", () => {
        const onAdd = vi.fn();
        render(
            <SectionListPanel
                pageId="home"
                pageLabel="Home"
                sections={[]}
                onChange={() => {}}
                onAdd={onAdd}
            />,
        );
        expect(screen.getByTestId("section-list-empty")).toBeTruthy();
        expect(screen.getByTestId("section-list-count").textContent).toContain("0");
        fireEvent.click(screen.getByTestId("section-list-empty-add"));
        expect(onAdd).toHaveBeenCalledTimes(1);
    });

    it("renders one row per section, with manifest-derived names", () => {
        render(
            <SectionListPanel
                pageId="home"
                pageLabel="Home"
                sections={THREE_SECTIONS}
                onChange={() => {}}
                onAdd={() => {}}
            />,
        );
        expect(screen.getByTestId("section-row-sec-1")).toBeTruthy();
        expect(screen.getByTestId("section-row-sec-2")).toBeTruthy();
        expect(screen.getByTestId("section-row-sec-3")).toBeTruthy();
        expect(screen.getByText("Image hero")).toBeTruthy();
        expect(screen.getByText("Trust strip")).toBeTruthy();
        expect(screen.getByText("Product grid")).toBeTruthy();
        expect(screen.getByTestId("section-list-count").textContent).toContain("3");
    });

    it("toggles a section's `enabled` flag when the eye icon is clicked", () => {
        const onChange = vi.fn();
        render(
            <SectionListPanel
                pageId="home"
                pageLabel="Home"
                sections={THREE_SECTIONS}
                onChange={onChange}
                onAdd={() => {}}
            />,
        );
        fireEvent.click(screen.getByTestId("section-row-sec-2-toggle"));
        expect(onChange).toHaveBeenCalledTimes(1);
        const next = onChange.mock.calls[0][0] as SectionInstance[];
        expect(next.find((s) => s.id === "sec-2")?.enabled).toBe(false);
        // Other rows untouched.
        expect(next.find((s) => s.id === "sec-1")?.enabled).toBe(true);
    });

    it("closes the row menu on Escape and on a press outside it", () => {
        render(
            <SectionListPanel
                pageId="home"
                pageLabel="Home"
                sections={THREE_SECTIONS}
                onChange={() => {}}
                onAdd={() => {}}
            />,
        );
        fireEvent.click(screen.getByTestId("section-row-sec-2-menu-trigger"));
        expect(screen.queryByTestId("section-row-sec-2-menu")).toBeTruthy();
        fireEvent.keyDown(document, { key: "Escape" });
        expect(screen.queryByTestId("section-row-sec-2-menu")).toBeNull();

        fireEvent.click(screen.getByTestId("section-row-sec-2-menu-trigger"));
        fireEvent.pointerDown(document.body);
        expect(screen.queryByTestId("section-row-sec-2-menu")).toBeNull();
    });

    it("deletes a section immediately (optimistic, no native confirm)", () => {
        const onChange = vi.fn();

        render(
            <SectionListPanel
                pageId="home"
                pageLabel="Home"
                sections={THREE_SECTIONS}
                onChange={onChange}
                onAdd={() => {}}
            />,
        );
        fireEvent.click(screen.getByTestId("section-row-sec-2-menu-trigger"));
        fireEvent.click(screen.getByTestId("section-row-sec-2-delete"));

        expect(onChange).toHaveBeenCalledTimes(1);
        const next = onChange.mock.calls[0][0] as SectionInstance[];
        expect(next.map((s) => s.id)).toEqual(["sec-1", "sec-3"]);
    });

    it("offers an undo toast that restores the deleted section at its index", () => {
        const onChange = vi.fn();
        const toastMock = vi.mocked(toast);
        render(
            <SectionListPanel
                pageId="home"
                pageLabel="Home"
                sections={THREE_SECTIONS}
                onChange={onChange}
                onAdd={() => {}}
            />,
        );
        fireEvent.click(screen.getByTestId("section-row-sec-2-menu-trigger"));
        fireEvent.click(screen.getByTestId("section-row-sec-2-delete"));

        // Optimistic delete fired first.
        expect(onChange).toHaveBeenCalledTimes(1);
        expect(
            (onChange.mock.calls[0][0] as SectionInstance[]).map((s) => s.id),
        ).toEqual(["sec-1", "sec-3"]);

        // The toast exposes an Undo action that restores sec-2 in place.
        expect(toastMock).toHaveBeenCalledTimes(1);
        const action = toastMock.mock.calls[0][0].action;
        expect(action).toBeTruthy();
        action?.onClick();
        expect(onChange).toHaveBeenCalledTimes(2);
        expect(
            (onChange.mock.calls[1][0] as SectionInstance[]).map((s) => s.id),
        ).toEqual(["sec-1", "sec-2", "sec-3"]);
    });

    it("duplicates a section with a fresh id", () => {
        const onChange = vi.fn();
        render(
            <SectionListPanel
                pageId="home"
                pageLabel="Home"
                sections={THREE_SECTIONS}
                onChange={onChange}
                onAdd={() => {}}
            />,
        );
        fireEvent.click(screen.getByTestId("section-row-sec-1-menu-trigger"));
        fireEvent.click(screen.getByTestId("section-row-sec-1-duplicate"));
        expect(onChange).toHaveBeenCalledTimes(1);
        const next = onChange.mock.calls[0][0] as SectionInstance[];
        expect(next).toHaveLength(4);
        // Clone is right after the source.
        expect(next[0].id).toBe("sec-1");
        expect(next[1].type).toBe("hero_image");
        expect(next[1].id).not.toBe("sec-1");
    });

    it("calls onEditSection when the Edit menu item is clicked", () => {
        const onEdit = vi.fn();
        render(
            <SectionListPanel
                pageId="home"
                pageLabel="Home"
                sections={THREE_SECTIONS}
                onChange={() => {}}
                onAdd={() => {}}
                onEditSection={onEdit}
            />,
        );
        fireEvent.click(screen.getByTestId("section-row-sec-3-menu-trigger"));
        fireEvent.click(screen.getByTestId("section-row-sec-3-edit"));
        expect(onEdit).toHaveBeenCalledWith("sec-3");
    });

    it("opens the picker via the header Add button", () => {
        const onAdd = vi.fn();
        render(
            <SectionListPanel
                pageId="home"
                pageLabel="Home"
                sections={THREE_SECTIONS}
                onChange={() => {}}
                onAdd={onAdd}
            />,
        );
        fireEvent.click(screen.getByTestId("section-list-add"));
        expect(onAdd).toHaveBeenCalledTimes(1);
    });
});
