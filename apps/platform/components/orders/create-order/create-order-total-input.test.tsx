// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CreateOrderTotalInput } from "./create-order-total-input";

afterEach(cleanup);

const setup = (total = 55_000) => {
    const onTotal = vi.fn();
    const view = render(<CreateOrderTotalInput total={total} onTotal={onTotal} label="total" />);
    return { onTotal, view, input: screen.getByRole<HTMLInputElement>("spinbutton", { name: "total" }) };
};

describe("the phone form's total", () => {
    it("holds what is typed until the box is left, then hands it over once", () => {
        const { onTotal, input } = setup();
        for (const typed of ["4", "48", "480", "4800", "48000"]) fireEvent.change(input, { target: { value: typed } });
        expect(input.value).toBe("48000");
        expect(onTotal).not.toHaveBeenCalled();
        fireEvent.blur(input);
        expect(onTotal.mock.calls).toEqual([[48_000]]);
    });

    it("takes it on Enter as well, and not a second time when the box is left", () => {
        const { onTotal, input } = setup();
        fireEvent.change(input, { target: { value: "50000" } });
        fireEvent.keyDown(input, { key: "Enter" });
        fireEvent.blur(input);
        expect(onTotal.mock.calls).toEqual([[50_000]]);
    });

    it("changes nothing when it is left empty or as it was, and shows the total again", () => {
        const { onTotal, input } = setup();
        fireEvent.change(input, { target: { value: "" } });
        fireEvent.blur(input);
        fireEvent.change(input, { target: { value: "55000" } });
        fireEvent.blur(input);
        expect(onTotal).not.toHaveBeenCalled();
        expect(input.value).toBe("55000");
    });
});
