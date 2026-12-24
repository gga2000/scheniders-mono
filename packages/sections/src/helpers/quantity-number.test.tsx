// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { QuantityNumber } from "./quantity-number";

afterEach(cleanup);

describe("QuantityNumber", () => {
  it("stands still on load and moves only when the count changes", () => {
    const { rerender } = render(<QuantityNumber value={2} />);
    expect(screen.getByText("2").className).not.toContain("bk-tick");
    rerender(<QuantityNumber value={3} />);
    expect(screen.getByText("3").className).toContain("bk-tick");
  });
});
