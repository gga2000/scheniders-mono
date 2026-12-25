// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CarFitField } from "./car-fit-field";

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k, language: "ar" }), useTextDir: () => "rtl" }));

afterEach(cleanup);

/** The page's held value, reduced to a state; `reset` stands in for «رجّع الكل». */
function Harness({ start, seen }: { start?: Record<string, string>; seen: (value: unknown) => void }) {
    const [value, setValue] = useState<unknown>(start);
    seen(value);
    return (
        <>
            <CarFitField name="يركب على" value={value} onSave={setValue} onClear={() => setValue(undefined)} />
            <button type="button" onClick={() => setValue(start)}>
                reset
            </button>
        </>
    );
}

function open(start?: Record<string, string>) {
    let last: unknown;
    render(<Harness start={start} seen={(v) => (last = v)} />);
    return { value: () => last, box: () => screen.getByLabelText(/placeholder/) as HTMLInputElement };
}

describe("CarFitField", () => {
    it("adds an offered car, takes its years, and keeps both languages", () => {
        const { value } = open();
        fireEvent.click(screen.getByRole("button", { name: "كيا سبورتج" }));
        expect(value()).toEqual({ ar: "كيا سبورتج", en: "Kia Sportage" });

        // A half-typed year stays in its box and is not written.
        const from = screen.getByLabelText("كيا سبورتج: attributes.cars.from") as HTMLInputElement;
        fireEvent.change(from, { target: { value: "٢٠١" } });
        expect(from.value).toBe("201");
        expect(value()).toEqual({ ar: "كيا سبورتج", en: "Kia Sportage" });
        fireEvent.change(from, { target: { value: "2016" } });
        fireEvent.change(screen.getByLabelText("كيا سبورتج: attributes.cars.to"), { target: { value: "2022" } });
        expect(value()).toEqual({ ar: "كيا سبورتج 2016 لحد 2022", en: "Kia Sportage 2016 to 2022" });
        // It is on the list now, so it is not offered again.
        expect(screen.queryByRole("button", { name: "كيا سبورتج" })).toBeNull();
    });

    it("takes a pasted list with its years, and a car nobody lists", () => {
        const { value, box } = open();
        fireEvent.change(box(), { target: { value: "تويوتا كورولا 2014-2019، تاتا زينون" } });
        fireEvent.keyDown(box(), { key: "Enter" });
        expect(value()).toEqual({ ar: "تويوتا كورولا 2014 لحد 2019، تاتا زينون", en: "Toyota Corolla 2014 to 2019, تاتا زينون" });
        expect(box().value).toBe("");
    });

    it("counts a car typed and left without pressing anything", () => {
        const { value, box } = open();
        act(() => box().focus());
        fireEvent.change(box(), { target: { value: "سبورتاج" } });
        act(() => box().blur());
        expect(value()).toEqual({ ar: "كيا سبورتج", en: "Kia Sportage" });
    });

    it("says every car at once, and gives the list back when that is taken off", () => {
        const { value } = open({ ar: "نيسان صني لحد 2015", en: "Nissan Sunny until 2015" });
        const all = screen.getByRole("button", { name: "attributes.cars.all" });
        fireEvent.click(all);
        expect(value()).toEqual({ ar: "كل السيارات", en: "All cars" });
        expect(screen.queryByText("نيسان صني")).toBeNull();
        fireEvent.click(all);
        expect(value()).toEqual({ ar: "نيسان صني لحد 2015", en: "Nissan Sunny until 2015" });
    });

    it("clears with its last car, puts swapped years right, and follows a reset", () => {
        const { value } = open({ ar: "دودج جارجر من 2015" });
        fireEvent.change(screen.getByLabelText("دودج جارجر: attributes.cars.to"), { target: { value: "2011" } });
        fireEvent.blur(screen.getByLabelText("دودج جارجر: attributes.cars.to"));
        expect(value()).toEqual({ ar: "دودج جارجر 2011 لحد 2015", en: "Dodge Charger 2011 to 2015" });
        fireEvent.click(screen.getByRole("button", { name: "attributes.value.clear دودج جارجر" }));
        expect(value()).toBeUndefined();
        fireEvent.click(screen.getByText("reset"));
        expect(screen.getByText("دودج جارجر")).toBeTruthy();
        expect((screen.getByLabelText("دودج جارجر: attributes.cars.to") as HTMLInputElement).value).toBe("");
    });
});
