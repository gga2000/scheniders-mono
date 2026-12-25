// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ProductEditorFormData } from "@/hooks/use-product-editor";
import { NumberBox } from "./number-box";
import { SizeFields } from "./size-fields";

vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (k: string, p?: Record<string, unknown>) => (p ? `${k} ${JSON.stringify(p)}` : k), language: "ar" }),
    useTextDir: () => "rtl",
}));

afterEach(cleanup);

type Sides = Pick<ProductEditorFormData, "dimensions_width" | "dimensions_depth" | "dimensions_height">;

function openSize(start: Partial<Sides> = {}, drawn = false) {
    let last: Sides;
    function Harness() {
        const [form, setForm] = useState({ image_url: "", dimensions_width: null, dimensions_depth: null, dimensions_height: null, ...start } as unknown as ProductEditorFormData);
        last = { dimensions_width: form.dimensions_width, dimensions_depth: form.dimensions_depth, dimensions_height: form.dimensions_height };
        return <SizeFields formData={form} updateField={(k, v) => setForm((f) => ({ ...f, [k]: v }))} drawn={drawn} />;
    }
    const { container } = render(<Harness />);
    const front = () => container.querySelector<HTMLElement>("[data-size-drawing] > div > span")!;
    return { held: () => last, side: (name: string) => screen.getByLabelText(`productEditor.size.${name}`) as HTMLInputElement, front };
}

describe("SizeFields", () => {
    it("keeps each side under its own name, and draws the front in those proportions", () => {
        const { held, side, front } = openSize();
        fireEvent.change(side("height"), { target: { value: "180" } });
        fireEvent.change(side("width"), { target: { value: "60" } });
        fireEvent.change(side("depth"), { target: { value: "68" } });
        expect(held()).toEqual({ dimensions_height: 180, dimensions_width: 60, dimensions_depth: 68 });
        // Three times as tall as it is wide, and never wider because it is deep.
        expect(parseInt(front().style.height) / parseInt(front().style.width)).toBeCloseTo(3, 0);
    });

    it("asks for the width when only another side is written", () => {
        const { side } = openSize();
        expect(screen.getByRole("status").textContent).toBe("productEditor.size.hint");
        fireEvent.change(side("height"), { target: { value: "85" } });
        expect(screen.getByRole("status").textContent).toBe("productEditor.size.needsWidth");
        fireEvent.change(side("width"), { target: { value: "60" } });
        expect(screen.getByRole("status").textContent).toBe("productEditor.size.hint");
    });

    it("says the store draws the piece only where the look does", () => {
        openSize({ dimensions_width: 60 }, true);
        expect(screen.getByRole("status").textContent).toBe("productEditor.size.drawn");
    });
});

function openBox(start: number | null, range: { min: number; max: number }) {
    let last: number | null = start;
    function Harness() {
        const [value, setValue] = useState(start);
        last = value;
        return (
            <>
                <NumberBox label="watts" value={value} onChange={setValue} {...range} />
                <button type="button" onClick={() => setValue(start)}>
                    reset
                </button>
            </>
        );
    }
    render(<Harness />);
    return { held: () => last, box: screen.getByLabelText("watts") as HTMLInputElement };
}

describe("NumberBox", () => {
    it("reads either script, thousands and decimals", () => {
        const { held, box } = openBox(null, { min: 0, max: 5000 });
        fireEvent.change(box, { target: { value: "١٬٤٥٠" } });
        expect(held()).toBe(1450);
        fireEvent.change(box, { target: { value: "60٫5" } });
        expect(held()).toBe(60.5);
        // A letter never lands.
        fireEvent.change(box, { target: { value: "60.5x" } });
        expect(box.value).toBe("60.5");
    });

    it("holds nothing for a number out of range, and says the range", () => {
        const { held, box } = openBox(20, { min: 10, max: 100 });
        fireEvent.focus(box);
        fireEvent.change(box, { target: { value: "900" } });
        expect(held()).toBeNull();
        expect(box.getAttribute("aria-invalid")).toBe("true");
        expect(screen.getByRole("alert").textContent).toBe('productEditor.number.range {"min":"10","max":"100"}');
        // Every number starts small: one still being typed is not wrong yet, one left there is.
        fireEvent.change(box, { target: { value: "5" } });
        expect(screen.queryByRole("alert")).toBeNull();
        fireEvent.blur(box);
        expect(box.value).toBe("5");
        expect(screen.getByRole("alert")).toBeTruthy();
    });

    it("shows a number set from outside instead of what was typed", () => {
        const { held, box } = openBox(20, { min: 10, max: 100 });
        fireEvent.change(box, { target: { value: "30." } });
        expect(held()).toBe(30);
        expect(box.value).toBe("30.");
        fireEvent.click(screen.getByText("reset"));
        expect(box.value).toBe("20");
        // A number that is not kept is put back too.
        fireEvent.change(box, { target: { value: "900" } });
        expect(held()).toBeNull();
        fireEvent.click(screen.getByText("reset"));
        expect(box.value).toBe("20");
    });
});
