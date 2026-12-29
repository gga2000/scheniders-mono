// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MaterialsField } from "./materials-field";

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k, language: "ar" }), useTextDir: () => "rtl" }));

afterEach(cleanup);

/** The page's held value, reduced to a state; `reset` stands in for «رجّع الكل». */
function Harness({ start, seen }: { start?: Record<string, string>; seen: (value: unknown) => void }) {
    const [value, setValue] = useState<unknown>(start);
    seen(value);
    return (
        <>
            <MaterialsField name="يشتغل على" value={value} onSave={setValue} onClear={() => setValue(undefined)} />
            <button type="button" onClick={() => setValue(start)}>
                reset
            </button>
        </>
    );
}

function open(start?: Record<string, string>) {
    let last: unknown;
    render(<Harness start={start} seen={(v) => (last = v)} />);
    return {
        value: () => last,
        box: () => screen.getByLabelText(/placeholder/) as HTMLInputElement,
        tap: (name: string) => fireEvent.click(screen.getByRole("button", { name })),
        picked: () => screen.getAllByRole("button", { pressed: true }).map((b) => b.textContent),
    };
}

describe("MaterialsField", () => {
    it("ticks materials in the order they are tapped, in both languages, and clears with the last", () => {
        const { value, tap, picked } = open();
        tap("طابوق");
        tap("خشب");
        expect(value()).toEqual({ ar: "طابوق، خشب", en: "Brick, Wood" });
        expect(picked()).toEqual(["خشب", "طابوق"]);
        tap("طابوق");
        expect(value()).toEqual({ ar: "خشب", en: "Wood" });
        tap("خشب");
        expect(value()).toBeUndefined();
    });

    it("takes a pasted list, ticks the ones it knows and lists the rest", () => {
        const { value, box, picked, tap } = open({ ar: "حديد", en: "Metal" });
        fireEvent.change(box(), { target: { value: "خشب وحديد، سيراميك، جلد" } });
        fireEvent.keyDown(box(), { key: "Enter" });
        expect(value()).toEqual({ ar: "حديد، خشب، سيراميك، جلد", en: "Metal, Wood, Ceramic, جلد" });
        expect(picked()).toEqual(["خشب", "حديد"]);
        expect(box().value).toBe("");
        tap("attributes.value.clear سيراميك");
        expect(value()).toEqual({ ar: "حديد، خشب، جلد", en: "Metal, Wood, جلد" });
    });

    it("counts a material typed and left without pressing anything, and leaves an empty box alone", () => {
        const { value, box } = open();
        act(() => box().focus());
        act(() => box().blur());
        expect(value()).toBeUndefined();
        act(() => box().focus());
        fireEvent.change(box(), { target: { value: "رخام" } });
        act(() => box().blur());
        // The shop's own word for marble stays its word.
        expect(value()).toEqual({ ar: "رخام", en: "Marble" });
        expect(screen.getByRole("button", { name: "مرمر" }).getAttribute("aria-pressed")).toBe("true");
    });

    it("reads what was typed before as plain words, and follows a reset", () => {
        const { value, tap, picked } = open({ ar: "", en: "wood and metal" });
        expect(picked()).toEqual(["خشب", "حديد"]);
        tap("جام");
        expect(value()).toEqual({ ar: "خشب، حديد، جام", en: "Wood, Metal, Glass" });
        fireEvent.click(screen.getByText("reset"));
        expect(picked()).toEqual(["خشب", "حديد"]);
    });
});
