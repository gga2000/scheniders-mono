// @vitest-environment jsdom
// Every box for dinars in the admin app is this one: it must read what people
// type in either set of digits, and never change an amount it cannot read.
import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MoneyBox } from "./money-box";

afterEach(cleanup);

function Box({ start = "", wrong }: { start?: string; wrong?: boolean }) {
  const [typed, setTyped] = useState(start);
  return <MoneyBox aria-label="Amount" value={typed} onChange={setTyped} wrong={wrong} />;
}
const box = () => screen.getByLabelText<HTMLInputElement>("Amount");
const write = (value: string) => fireEvent.change(box(), { target: { value } });

describe("a box for dinars", () => {
  it("marks the thousands while the amount is written, in Latin or Arabic digits", () => {
    render(<Box />);
    write("25000");
    expect(box().value).toBe("25,000");
    write("٣٥٬٠٠٠");
    expect(box().value).toBe("35,000");
  });

  it("puts an amount with its currency into plain digits once the box is left", () => {
    render(<Box />);
    write("40.000 د.ع");
    expect(box().value).toBe("40.000 د.ع");
    fireEvent.blur(box());
    expect(box().value).toBe("40,000");
  });

  it("leaves what it cannot read as it was typed, so the form can say why", () => {
    render(<Box wrong />);
    write("12k");
    fireEvent.blur(box());
    expect(box().value).toBe("12k");
    expect(box().getAttribute("aria-invalid")).toBe("true");
  });
});
