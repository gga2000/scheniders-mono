// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AmountInput } from "./amount-input";

afterEach(cleanup);

const left = vi.fn();
function Box() {
    const [steps, setSteps] = useState(6);
    return (
        <>
            <AmountInput steps={steps} step={0.25} onSteps={setSteps} onBlur={left} aria-label="amount" />
            <output>{steps}</output>
        </>
    );
}

it("reads kilos and keeps whole steps, in either digits, and shows the amount kept once it is left", () => {
    render(<Box />);
    const box = screen.getByLabelText("amount") as HTMLInputElement;
    const kept = () => screen.getByRole("status").textContent;
    expect(box.value).toBe("1.5");
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: "2." } });
    expect([box.value, kept()]).toEqual(["2.", "8"]);
    fireEvent.change(box, { target: { value: "٢٫٦" } });
    expect([box.value, kept()]).toEqual(["2.6", "10"]);
    fireEvent.blur(box);
    expect(box.value).toBe("2.5");
    expect(left).toHaveBeenCalledOnce();
});
