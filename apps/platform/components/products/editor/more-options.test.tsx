// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { MoreRow, useMoreRows } from "./more-options";

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k }), useTextDir: () => "ltr" }));

afterEach(cleanup);

describe("MoreRow", () => {
    it("closed, it still says what it holds; open, it shows its fields", () => {
        const onToggle = vi.fn();
        const { rerender } = render(
            <MoreRow id="more-codes" label="Short name and SKU" value="فيوجن · SCHN-FUSION" open={false} onToggle={onToggle}>
                <input aria-label="SKU" />
            </MoreRow>,
        );
        expect(screen.getByText("فيوجن · SCHN-FUSION")).toBeTruthy();
        expect(screen.queryByLabelText("SKU")).toBeNull();

        fireEvent.click(screen.getByRole("button", { name: /Short name and SKU/ }));
        expect(onToggle).toHaveBeenCalledTimes(1);

        rerender(
            <MoreRow id="more-codes" label="Short name and SKU" value="x" open onToggle={onToggle}>
                <input aria-label="SKU" />
            </MoreRow>,
        );
        expect(screen.getByLabelText("SKU")).toBeTruthy();
        expect(screen.getByRole("button", { name: /Short name and SKU/ }).getAttribute("aria-expanded")).toBe("true");
    });

    it("a viewer opens and closes rows but cannot change what is inside", () => {
        render(
            <MoreRow id="more-codes" label="Codes" value="x" open onToggle={vi.fn()} readOnly>
                <input aria-label="SKU" />
            </MoreRow>,
        );
        expect((screen.getByRole("button", { name: /Codes/ }) as HTMLButtonElement).disabled).toBe(false);
        expect((screen.getByLabelText("SKU").closest("fieldset") as HTMLFieldSetElement).disabled).toBe(true);
    });
});

describe("useMoreRows", () => {
    it("keeps several rows open, and open() never closes a row", () => {
        const { result } = renderHook(() => useMoreRows());
        act(() => result.current.toggle("a"));
        act(() => result.current.toggle("b"));
        expect([...result.current.openRows]).toEqual(["a", "b"]);
        act(() => result.current.open("a"));
        expect(result.current.openRows.has("a")).toBe(true);
        act(() => result.current.toggle("a"));
        expect(result.current.openRows.has("a")).toBe(false);
    });

    it("starts with the given rows open, and remembers every row ever opened", () => {
        const { result } = renderHook(() => useMoreRows(["section-notes"]));
        expect(result.current.openRows.has("section-notes")).toBe(true);
        act(() => result.current.open("more-barcode"));
        act(() => result.current.toggle("more-barcode"));
        expect(result.current.openRows.has("more-barcode")).toBe(false);
        expect(result.current.seen.has("more-barcode")).toBe(true);
    });
});
