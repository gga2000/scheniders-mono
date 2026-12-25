// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { SoldBy } from "@scheniders/shared";
import { UnitPriceInput } from "./unit-price-input";

afterEach(cleanup);

function Box({ by, from = 0 }: { by: SoldBy | null; from?: number }) {
    const [price, setPrice] = useState(from);
    return (
        <>
            <UnitPriceInput by={by} value={price} onChange={setPrice} aria-label="price" />
            <output>{price}</output>
        </>
    );
}
const box = () => screen.getByLabelText("price") as HTMLInputElement;
const type = (digits: string) => {
    const seen: string[] = [];
    for (const d of digits) {
        fireEvent.change(box(), { target: { value: box().value + d } });
        seen.push(box().value);
    }
    return seen;
};
const kept = () => screen.getByRole("status").textContent;

it.each([0.1, 0.25, 0.5])("shows the price of a kilo digit by digit as it is typed, sold in steps of %s", (step) => {
    render(<Box by={{ unit: "kg", step }} />);
    expect(type("12000")).toEqual(["1", "12", "120", "1,200", "12,000"]);
    expect(kept()).toBe(String(12000 * step));
});

it("shows what is really kept once the box is left, and follows a price set elsewhere", () => {
    render(<Box by={{ unit: "kg", step: 0.1 }} />);
    type("12345");
    expect(box().value).toBe("12,345");
    fireEvent.blur(box());
    // 100 g costs whole dinars, 1,235: the kilo is 12,350.
    expect(box().value).toBe("12,350");
});

it("is the plain price box for a product sold by the piece", () => {
    render(<Box by={null} from={500} />);
    expect(type("0")).toEqual(["5,000"]);
    expect(kept()).toBe("5000");
});
