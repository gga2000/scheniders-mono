// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ProductAttributesSection, sliderStep } from "./product-attributes-section";
import type { SpecChanges } from "./use-spec-changes";

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k, language: "en" }), useTextDir: () => "ltr" }));
const notes = {
    id: "def-notes",
    key: "notes",
    kind: "group_list",
    name_i18n: { en: "Notes" },
    group_keys: [{ key: "top", label_i18n: { en: "Top" } }],
    options: [],
};
const watts = { id: "def-watts", key: "watts", kind: "range", name_i18n: { en: "Power" }, unit_i18n: { en: "W" }, range_min: 1, range_max: 3000 };
const cars = { id: "def-cars", key: "fits_car", kind: "text", name_i18n: { en: "Fits these cars" } };
const works = { id: "def-works", key: "works_on", kind: "text", name_i18n: { en: "Works on" } };
vi.mock("@/hooks/use-product-attributes-query", () => ({ useAttributeDefsQuery: () => ({ data: [notes, watts, cars, works], refetch: vi.fn() }) }));
vi.mock("@/hooks/use-store-looks", () => ({ useStoreLooks: () => [] }));

afterEach(cleanup);

/** The page's held specs, reduced to a state; `reset` stands in for «رجّع الكل». */
function Harness({ seen }: { seen: (values: Record<string, unknown>) => void }) {
    const [values, setValues] = useState<Record<string, unknown>>({});
    seen(values);
    const changes: SpecChanges = {
        values,
        set: (defId, value) => setValues((prev) => ({ ...prev, [defId]: value })),
        unset: (defId) =>
            setValues((prev) => {
                const rest = { ...prev };
                delete rest[defId];
                return rest;
            }),
    };
    return (
        <>
            <ProductAttributesSection changes={changes} />
            <button type="button" onClick={() => setValues({})}>
                reset
            </button>
        </>
    );
}

describe("ProductAttributesSection: a list of words", () => {
    it("holds the words as they are typed, keeps a trailing comma in the box, and empties on a reset", () => {
        let last: Record<string, unknown> = {};
        render(<Harness seen={(v) => (last = v)} />);
        const box = screen.getByLabelText("Notes — Top") as HTMLInputElement;

        fireEvent.change(box, { target: { value: "jasmine، " } });
        expect(last).toEqual({ "def-notes": { top: ["jasmine"] } });
        expect(box.value).toBe("jasmine، ");

        fireEvent.change(box, { target: { value: "jasmine، amber" } });
        expect(last).toEqual({ "def-notes": { top: ["jasmine", "amber"] } });

        fireEvent.click(screen.getByText("reset"));
        expect(box.value).toBe("");
    });
});

describe("ProductAttributesSection: a number", () => {
    it("takes one typed that the slider would never land on, and drags on round ones", () => {
        let last: Record<string, unknown> = {};
        render(<Harness seen={(v) => (last = v)} />);
        const box = screen.getByRole("textbox", { name: "Power" }) as HTMLInputElement;
        const slider = screen.getByRole("slider", { name: "Power" }) as HTMLInputElement;

        fireEvent.change(box, { target: { value: "1453" } });
        expect(last).toEqual({ "def-watts": 1453 });
        expect(slider.value).toBe("1453");

        fireEvent.change(slider, { target: { value: "1492.4" } });
        expect(last).toEqual({ "def-watts": 1500 });
        expect(box.value).toBe("1500");
        fireEvent.change(slider, { target: { value: "1" } });
        expect(last).toEqual({ "def-watts": 1 });

        // Emptied, or more than the field allows: no value is held.
        fireEvent.change(box, { target: { value: "" } });
        expect(last).toEqual({});
        fireEvent.change(box, { target: { value: "9000" } });
        expect(last).toEqual({});
        expect(box.getAttribute("aria-invalid")).toBe("true");
    });

    it("moves by a step that suits the range", () => {
        expect([5, 10, 50, 100, 200, 1000, 3000, 10_000].map(sliderStep)).toEqual([0.1, 0.1, 0.5, 0.5, 1, 5, 20, 50]);
    });
});

describe("ProductAttributesSection: the cars a part fits", () => {
    it("opens the car list once its code is here, and holds what it writes", async () => {
        let last: Record<string, unknown> = {};
        render(<Harness seen={(v) => (last = v)} />);
        expect(screen.getByText("Fits these cars")).toBeTruthy();

        fireEvent.click(await screen.findByRole("button", { name: "attributes.cars.all" }));
        expect(last).toEqual({ "def-cars": { ar: "كل السيارات", en: "All cars" } });
    });
});

describe("ProductAttributesSection: the materials a tool works on", () => {
    it("opens the list of materials once its code is here, and holds what it writes", async () => {
        let last: Record<string, unknown> = {};
        render(<Harness seen={(v) => (last = v)} />);
        expect(screen.getByText("Works on")).toBeTruthy();

        fireEvent.click(await screen.findByRole("button", { name: "Wood" }));
        expect(last).toEqual({ "def-works": { ar: "خشب", en: "Wood" } });
    });
});
